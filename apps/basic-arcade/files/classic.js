// SPDX-License-Identifier: Apache-2.0
// Portable source interpreter for the vintage targets. No host code evaluation.
var Classic = (function () {
  'use strict';
  const has = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);
  function fail(message) {
    throw Error(message);
  }
  function dialect(id) {
    if (!has(Targets, id) || id === 'arcade') fail('Unknown vintage target');
    return {
      spec: Targets[id],
      zx: id === 'spectrum',
      bbc: id === 'bbc',
      trs: id === 'trs80-level2',
      apple: id === 'applesoft',
      cbm: id === 'c64',
    };
  }
  // Microsoft listings often omit spaces. Match reserved words only outside strings.
  const compact =
    /^(GOSUB|GOTO|RETURN|RESTORE|PRINT|INPUT|THEN|ELSE|FOR|NEXT|STEP|LET|IF|TO|DIM|READ|REM|ON|AND|OR|NOT|POKE|HPLOT|HCOLOR|COLOR|SET|RESET|END|GET)(?=[A-Z0-9_])/i;
  function tokens(line, ms) {
    let a = [],
      s = line.trim();
    while (s) {
      if (a.length >= 240) fail('Line too complex');
      if (ms) {
        const keyword = compact.exec(s);
        if (keyword) {
          if (keyword[1].toUpperCase() === 'REM') break;
          a.push(keyword[1].toUpperCase());
          s = s.slice(keyword[1].length).trimStart();
          continue;
        }
      }
      const m =
        /^(?:"((?:""|[^"])*)"|(\d+\.?\d*|\.\d+)([Ee][+-]?\d+)?|([A-Za-z_]\w*[$%]?)|(<>|<=|>=|[?@;:+*\/^(),=<>-]))/.exec(
          s,
        );
      if (!m) {
        if (s[0] === "'") break;
        fail('Unexpected character ' + s[0]);
      }
      s = s.slice(m[0].length).trimStart();
      if (m[1] !== undefined) a.push({ value: m[1].replace(/""/g, '"') });
      else if (m[2]) a.push({ value: Number(m[0]) });
      else {
        let k = (m[4] || m[5]).toUpperCase();
        if (
          ms &&
          m[4] &&
          ![
            'FOR',
            'GOTO',
            'GOSUB',
            'RESTORE',
            'RETURN',
            'POINT',
            'COLOR',
            'HCOLOR',
            'INKEY$',
            'LEFT$',
            'RIGHT$',
          ].includes(k)
        ) {
          const split = k.slice(1).search(/THEN|GOTO|GOSUB|ELSE|AND|OR|TO|STEP/);
          if (split >= 0) {
            s = k.slice(split + 1) + s;
            k = k.slice(0, split + 1);
          }
        }
        if (k === 'REM') break;
        a.push(k === '?' ? 'PRINT' : k);
      }
    }
    return a;
  }
  const priority = {
    OR: 1,
    AND: 2,
    '=': 3,
    '<>': 3,
    '<': 3,
    '>': 3,
    '<=': 3,
    '>=': 3,
    '+': 4,
    '-': 4,
    '*': 5,
    '/': 5,
    MOD: 5,
    DIV: 5,
    '^': 7,
  };
  const common =
    'ABS INT SGN SIN COS TAN ATN SQR LOG EXP LEN VAL STR$ ASC CHR$ LEFT$ RIGHT$ MID$ RND'.split(
      ' ',
    );
  function numberedLine(s) {
    return /^(\d+)\s*(.*)$/.exec(s.trim());
  }
  function compile(source, id) {
    const { spec, zx, bbc, trs, apple, cbm } = dialect(id);
    if (source.length > 24000) fail('Program exceeds 24000 characters');
    const lines = source.replace(/\r/g, '').split('\n');
    if (lines.length > 650) fail('Too many lines');
    const rows = [],
      labels = Object.create(null),
      procs = Object.create(null),
      data = [],
      listed = [];
    let numbered = false,
      plain = false;
    lines.forEach((s, i) => {
      s = s.trim();
      if (!s) return;
      if (s.length > 512) fail('Line ' + (i + 1) + ' too long');
      const m = numberedLine(s);
      if (m) numbered = true;
      else if (!/^('|REM\b)/i.test(s)) plain = true;
      if (!m && /^('|REM\b)/i.test(s)) return;
      listed.push({ no: m ? Number(m[1]) : i + 1, s: m ? m[2] : s });
    });
    if (numbered && plain) fail('Do not mix numbered and unnumbered lines');
    if (numbered) listed.sort((a, b) => a.no - b.no);
    const functions = common.slice();
    if (trs || zx || bbc) functions.push('POINT', 'INKEY$');
    if (cbm) functions.push('PEEK');

    if (zx) functions.push('CODE', 'ASN', 'ACS', 'LN');
    if (bbc) functions.push('LN');
    function line({ no, s }) {
      if (no > 99999 || has(labels, no)) fail('Invalid or duplicate line');
      if (numbered) labels[no] = rows.length;
      const t = tokens(s, trs || apple || cbm);
      let i = 0;
      const peek = () => t[i],
        take = (k) => (peek() === k ? (i++, true) : false);
      function need(k) {
        if (!take(k)) fail('Expected ' + k);
      }
      function ident() {
        const k = t[i++];
        if (typeof k !== 'string' || !/^[A-Z_]/.test(k)) fail('Expected a name');
        return k;
      }
      function functionName() {
        if (take('FN')) return 'FN' + ident();
        const f = ident();
        if (!/^FN.+/.test(f)) fail('Expected FN');
        return f;
      }
      function name() {
        const k = ident();
        if ((cbm || apple || trs) && k.replace(/[$%]$/, '').length > 2)
          return k.slice(0, 2) + (k.match(/[$%]$/) || [''])[0];
        return k;
      }
      function list(fn) {
        const values = [fn()];
        while (take(',')) values.push(fn());
        return values;
      }
      function args() {
        need('(');
        const a = list(() => expr());
        need(')');
        return a;
      }
      function ref() {
        const k = name();
        return [k, peek() === '(' ? args() : null];
      }
      function expr(p = 1) {
        let e,
          k = peek();
        if (take('-')) e = ['neg', expr(6)];
        else if (take('+')) e = expr(6);
        else if (take('NOT')) e = ['not', expr(3)];
        else if (take('(')) {
          e = expr();
          need(')');
        } else if (k && typeof k === 'object') {
          i++;
          e = ['lit', k.value];
        } else if ((bbc || zx) && take('PI')) e = ['lit', Math.PI];
        else if (bbc && (k === 'TRUE' || k === 'FALSE')) {
          i++;
          e = ['lit', k === 'TRUE' ? -1 : 0];
        } else if (typeof k === 'string' && k.startsWith('FN') && !trs) {
          const fn = functionName();
          e = ['user', fn, peek() === '(' ? args() : []];
        } else if (functions.includes(k)) {
          i++;
          let a = [];
          if (peek() === '(') a = args();
          else if (k !== 'INKEY$' && !(k === 'RND' && (zx || bbc)) && (zx || bbc)) a = [expr(6)];
          const n =
            k === 'MID$'
              ? [2, 3]
              : ['LEFT$', 'RIGHT$', 'POINT'].includes(k)
                ? [2]
                : k === 'RND' && zx
                  ? [0]
                  : k === 'RND' && bbc
                    ? [0, 1]
                    : k === 'INKEY$'
                      ? [0, 1]
                      : [1];
          if (!n.includes(a.length)) fail('Wrong argument count for ' + k);
          e = ['fn', k, a];
        } else if (zx && typeof k === 'string' && k.endsWith('$') && t[i + 1] === '(') {
          const n = name();
          need('(');
          const first = peek() === 'TO' ? ['lit', 1] : expr();
          if (take('TO')) {
            const last = peek() === ')' ? null : expr();
            need(')');
            e = ['slice', n, [first, last]];
          } else {
            const idx = [first];
            while (take(',')) idx.push(expr());
            need(')');
            e = ['var', [n, idx]];
          }
        } else e = ['var', ref()];
        while (has(priority, peek()) && priority[peek()] >= p) {
          const op = t[i++];
          if (!bbc && (op === 'MOD' || op === 'DIV')) fail(op + ' needs BBC BASIC');
          e = [op, e, expr(priority[op] + (op === '^' ? 0 : 1))];
        }
        return e;
      }
      function emit(op, ...a) {
        const row = { no, op, a };
        rows.push(row);
        return row;
      }
      const end = () => i >= t.length || peek() === ':' || peek() === 'ELSE';
      function branch() {
        if (peek() && typeof peek().value === 'number') {
          emit('GOTO', expr());
          if (take(':')) sequence();
        } else sequence();
      }
      function statement() {
        const k = peek();
        if (take('IF')) {
          const test = expr();
          if (peek() !== 'GOTO') need('THEN');
          const cond = emit('IF', test);
          branch();
          if ((trs || bbc) && take('ELSE')) {
            const jump = emit('JUMP');
            cond.to = rows.length;
            branch();
            jump.to = rows.length;
          } else cond.to = rows.length;
          return;
        }
        if (take('PRINT')) {
          let pos = null;
          if (trs && take('@')) {
            pos = [expr()];
            need(',');
          }
          let parts = [];
          while (!end()) {
            if (zx && take('AT')) {
              if (parts.length || pos) emit('PRINT', parts.concat(';'), pos);
              parts = [];
              const y = expr();
              need(',');
              pos = [y, expr()];
              take(';');
            } else if ((trs || apple || cbm) && take('TAB')) {
              need('(');
              parts.push(['tab', expr()]);
              need(')');
            } else if (take(';')) parts.push(';');
            else if (take(',')) parts.push(',');
            else parts.push(expr());
          }
          emit('PRINT', parts, pos);
          return;
        }
        if (take('GO')) {
          if (take('TO')) emit('GOTO', expr());
          else {
            need('SUB');
            emit('GOSUB', expr());
          }
          return;
        }
        if (take('GOTO') || take('GOSUB')) {
          emit(k, expr());
          return;
        }
        if (take('ON')) {
          const test = expr(),
            op = ident();
          if (op !== 'GOTO' && op !== 'GOSUB') fail('Expected GOTO or GOSUB');
          emit(
            'ON',
            test,
            op,
            list(() => expr()),
          );
          return;
        }
        if (take('RETURN') || take('END') || take('STOP')) {
          emit(k);
          return;
        }
        if (take('FOR')) {
          const key = name();
          need('=');
          const start = expr();
          need('TO');
          const last = expr();
          emit('FOR', key, start, last, take('STEP') ? expr() : ['lit', 1]);
          return;
        }
        if (take('NEXT')) {
          if (end()) emit('NEXT');
          else list(name).forEach((n) => emit('NEXT', n));
          return;
        }
        if (take('DIM') || take('READ')) {
          list(ref).forEach((r) => {
            if (k === 'DIM' && !r[1]) fail('DIM needs bounds');
            emit(k, r);
          });
          return;
        }
        if (take('DATA')) {
          do {
            const sign = take('-') ? -1 : 1,
              v = t[i++];
            if (!v) fail('Expected data');
            data.push({
              no,
              value:
                typeof v === 'string' ? v : typeof v.value === 'number' ? sign * v.value : v.value,
            });
          } while (take(','));
          emit('NOP');
          return;
        }
        if (take('RESTORE')) {
          emit(k, end() ? null : expr());
          return;
        }
        if (take('INPUT')) {
          let prompt = '';
          if (peek() && typeof peek().value === 'string') {
            prompt = t[i++].value;
            if (!take(';')) need(',');
          }
          list(ref).forEach((r) => {
            emit('INPUT', r, prompt);
            prompt = '';
          });
          return;
        }
        if ((cbm || apple) && take('GET')) {
          emit('GET', ref());
          return;
        }
        if (!trs && k === 'DEF' && /^FN/.test(t[i + 1])) {
          i++;
          const fn = functionName();
          let params = [];
          if (take('(')) {
            params = list(name);
            need(')');
          }
          need('=');
          emit('FUNCTION', fn, params, expr());
          return;
        }
        if (bbc) {
          if (take('REPEAT') || take('ENDPROC')) {
            emit(k);
            return;
          }
          if (take('UNTIL')) {
            emit(k, expr());
            return;
          }
          if (take('LOCAL')) {
            emit(k, list(name));
            return;
          }
          if (take('DEF')) {
            const proc = ident();
            if (!/^PROC.+/.test(proc) || has(procs, proc)) fail('Invalid procedure');
            let params = [];
            if (take('(')) {
              params = list(name);
              need(')');
            }
            procs[proc] = { to: rows.length + 1, params };
            emit('DEF');
            return;
          }
          if (/^PROC\w+/.test(k)) {
            i++;
            emit('PROC', k, peek() === '(' ? args() : []);
            return;
          }
        }
        if (trs && take('RANDOM')) {
          emit('RANDOM');
          return;
        }
        if (zx && take('RANDOMIZE')) {
          emit('RANDOM', end() ? null : expr());
          return;
        }
        if (apple && take('HPLOT')) {
          let connect = take('TO');
          do {
            const x = expr();
            need(',');
            emit('DRAW', connect ? 'LINE' : 'PLOT', [x, expr()]);
            connect = true;
          } while (take('TO'));
          return;
        }
        if (has(spec.commands, k)) {
          i++;
          const arity = spec.commands[k];
          if (apple && (k === 'HCOLOR' || k === 'COLOR')) need('=');
          const a = trs && arity ? args() : arity ? list(() => expr()) : [];
          if (a.length !== arity) fail('Wrong argument count for ' + k);
          emit('DRAW', k, a);
          return;
        }
        if (!take('LET') && zx) fail('Spectrum assignments need LET');
        const variable = ref();
        need('=');
        emit('LET', variable, expr());
      }
      function sequence() {
        do {
          if (!end()) statement();
        } while (take(':'));
      }
      sequence();
      if (i !== t.length) fail('Unexpected ' + (peek().value ?? peek()));
    }
    listed.forEach((l) => {
      try {
        line(l);
      } catch (e) {
        fail('Line ' + l.no + ': ' + e.message);
      }
    });
    const stack = [];
    rows.forEach((r, i) => {
      if (r.op === 'FOR' || r.op === 'REPEAT') stack.push(i);
      if (r.op === 'NEXT' || r.op === 'UNTIL') {
        const j = stack.pop();
        if (j === undefined || rows[j].op !== (r.op === 'NEXT' ? 'FOR' : 'REPEAT'))
          fail('Line ' + r.no + ': unmatched ' + r.op);
        r.from = j;
        rows[j].to = i;
      }
    });
    if (stack.length) fail('Unclosed loop at line ' + rows[stack.pop()].no);
    const definitions = Object.create(null);
    for (const row of rows) if (row.op === 'FUNCTION') definitions[row.a[0]] = row.a;
    return { id, rows, labels, procs, data, definitions, game: false };
  }
  function machine(host, id) {
    const { zx, bbc, trs, cbm, apple } = dialect(id),
      base = zx ? 1 : 0,
      yes = zx ? 1 : -1;
    const vars = Object.create(null),
      arrays = Object.create(null);
    let cells = 0,
      random = Math.random(),
      seed = null,
      locals = [],
      carry = '';
    function safe(v) {
      if (typeof v === 'number' && !Number.isFinite(v)) fail('Number out of range');
      if (typeof v === 'string' && v.length > 4096) fail('String too long');
      return v;
    }
    function num(v) {
      if (typeof v !== 'number') fail('Expected number');
      return safe(v);
    }
    function text(v) {
      if (typeof v !== 'string') fail('Expected text');
      return v;
    }
    function empty(k) {
      return k.endsWith('$') ? '' : 0;
    }
    function scope(k) {
      for (let i = locals.length - 1; i >= 0; i--) if (has(locals[i], k)) return locals[i];
      return vars;
    }
    function get(k) {
      const s = scope(k);
      if (zx && !has(s, k)) fail('Undefined ' + k);
      return has(s, k) ? s[k] : empty(k);
    }
    function dim(k, bounds) {
      if (has(arrays, k)) fail('Already dimensioned ' + k);
      if (bounds.length > 4) fail('At most four dimensions');
      let size = 1;
      bounds.forEach((b) => {
        if (!Number.isInteger(b) || b < base) fail('Invalid bound');
        size *= b + 1 - base;
        if (size + cells > 4096) fail('Array limit of 4096 cells');
      });
      arrays[k] = { bounds, data: new Array(size).fill(empty(k)) };
      cells += size;
    }
    function offset(k, indexes) {
      if (!has(arrays, k) && !zx && !bbc)
        dim(
          k,
          indexes.map(() => 10),
        );
      const a = arrays[k];
      if (!a) fail('Use DIM for ' + k);
      if (indexes.length !== a.bounds.length) fail('Wrong dimensions for ' + k);
      return indexes.reduce((pos, n, i) => {
        n = Math.trunc(num(n));
        if (n < base || n > a.bounds[i]) fail('Index out of bounds for ' + k);
        return pos * (a.bounds[i] + 1 - base) + n - base;
      }, 0);
    }
    function put(k, v, indexes) {
      v = k.endsWith('$') ? safe(text(v)) : k.endsWith('%') ? Math.trunc(num(v)) : num(v);
      if (indexes) {
        const pos = offset(k, indexes);
        arrays[k].data[pos] = v;
      } else scope(k)[k] = v;
    }
    function rnd(n) {
      if (trs && n > 0) return 1 + Math.floor(Math.random() * Math.trunc(n));
      if ((apple || cbm || bbc) && n === 0) return random;
      if (n < 0) seed = Math.trunc(-n) >>> 0;
      random =
        seed === null
          ? Math.random()
          : (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      if (bbc && n > 1) return 1 + Math.floor(random * Math.trunc(n));
      if (bbc && n === undefined) return (random * 4294967296) | 0;
      return random;
    }
    function call(k, [x, y, z]) {
      switch (k) {
        case 'RND':
          return rnd(x === undefined ? undefined : num(x));
        case 'INKEY$':
          return host.key() || '';
        case 'POINT':
          return host.point(num(x), num(y));
        case 'PEEK':
          return host.peek(num(x));

        case 'LEN':
          return text(x).length;
        case 'STR$':
          return (!zx && !bbc && num(x) >= 0 ? ' ' : '') + String(num(x));
        case 'VAL':
          return parseFloat(text(x)) || 0;
        case 'ASC':
        case 'CODE':
          return text(x).charCodeAt(0) || 0;
        case 'CHR$':
          return String.fromCharCode(num(x) & 255);
        case 'LEFT$':
          return text(x).slice(0, Math.max(0, num(y)));
        case 'RIGHT$':
          return text(x).slice(Math.max(0, x.length - Math.max(0, num(y))));
        case 'MID$':
          return text(x).substr(Math.max(0, num(y) - 1), z === undefined ? x.length : num(z));
      }
      const math = {
        INT: Math.floor,
        ABS: Math.abs,
        SGN: Math.sign,
        SQR: Math.sqrt,
        COS: Math.cos,
        SIN: Math.sin,
        TAN: Math.tan,
        ATN: Math.atan,
        ASN: Math.asin,
        ACS: Math.acos,
        LOG: bbc ? Math.log10 : Math.log,
        LN: Math.log,
        EXP: Math.exp,
      };
      return math[k](num(x));
    }
    let definitions, work;
    function ev(e) {
      if (--work < 0) fail('Expression budget exceeded');
      return safe(evaluate(e));
    }
    function evaluate([k, x, y]) {
      if (k === 'lit') return x;
      if (k === 'slice')
        return text(get(x)).slice(num(ev(y[0])) - 1, y[1] ? num(ev(y[1])) : undefined);
      if (k === 'user') {
        const def = definitions[x];
        if (!def || def[1].length !== y.length) fail('Check function ' + x);
        if (locals.length >= 64) fail('Call stack full');
        const values = y.map(ev),
          frame = Object.create(null);
        locals.push(frame);
        try {
          def[1].forEach((key, i) => {
            frame[key] = empty(key);
            put(key, values[i]);
          });
          return ev(def[2]);
        } finally {
          locals.pop();
        }
      }
      if (k === 'var') {
        const [name, idx] = x;
        if (!idx) return get(name);
        if (zx && name.endsWith('$') && !has(arrays, name) && idx.length === 1)
          return text(get(name)).charAt(num(ev(idx[0])) - 1);
        const pos = offset(name, idx.map(ev));
        return arrays[name].data[pos];
      }
      if (k === 'fn') return call(x, y.map(ev));
      const a = ev(x);
      if (k === 'neg') return -num(a);
      if (k === 'not') return zx ? +!a : ~num(a);
      const b = ev(y);
      if (k === 'AND') {
        if (!zx) return num(a) & num(b);
        return num(b) ? a : typeof a === 'string' ? '' : 0;
      }
      if (k === 'OR') return zx ? (b ? 1 : a) : num(a) | num(b);
      if (typeof a !== typeof b) fail('Type mismatch');
      switch (k) {
        case '=':
          return a === b ? yes : 0;
        case '<>':
          return a !== b ? yes : 0;
        case '<':
          return a < b ? yes : 0;
        case '>':
          return a > b ? yes : 0;
        case '<=':
          return a <= b ? yes : 0;
        case '>=':
          return a >= b ? yes : 0;
        case '+':
          return a + b;
      }
      num(a);
      num(b);
      if (!b && ['DIV', 'MOD', '/'].includes(k)) fail('Division by zero');
      switch (k) {
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          return a / b;
        case '^':
          return Math.pow(a, b);
        case 'DIV':
          return Math.trunc(a / b);
        case 'MOD':
          return a % b;
      }
      fail('Unknown operator');
    }
    function ref([k, idx]) {
      return [k, idx && idx.map(ev)];
    }
    function input(k, s, indexes) {
      if (!k.endsWith('$')) {
        if (!s.trim() || !Number.isFinite(Number(s))) fail('Enter a number');
        s = Number(s);
      }
      put(k, s, indexes);
    }
    function exec(p, section, budget, state) {
      if (p.id !== id || section !== 'MAIN') fail('Wrong target');
      const { rows, labels, data, procs } = p;
      const st = state || { pc: 0, loops: [], calls: [], cursor: 0, frames: [] };
      locals = st.frames;
      definitions = p.definitions;
      delete st.input;
      delete st.indexes;
      delete st.delay;
      function enter(kind, to) {
        if (st.calls.length >= 64) fail('Call stack full');
        st.calls.push({ kind, pc: st.pc, loops: st.loops });
        st.loops = [];
        st.pc = to;
      }
      function jump(op, n) {
        if (!has(labels, n)) fail('Unknown line ' + n);
        if (op === 'GOSUB') enter(op, labels[n]);
        else {
          st.pc = labels[n];
          st.loops = st.loops.filter((f) => st.pc > f.at && st.pc <= f.end);
        }
      }
      const deadline = Date.now() + 12;
      while (st.pc < rows.length) {
        if (--budget < 0 || (budget % 32 === 0 && Date.now() >= deadline)) return st;
        const at = st.pc++,
          row = rows[at],
          [x, y, z, w] = row.a;
        try {
          work = 4096;
          switch (row.op) {
            case 'END':
            case 'STOP':
              return { done: true };
            case 'IF':
              if (!ev(x)) st.pc = row.to;
              break;
            case 'JUMP':
              st.pc = row.to;
              break;
            case 'GOTO':
            case 'GOSUB':
              jump(row.op, ev(x));
              break;
            case 'ON': {
              const j = Math.trunc(ev(x)) - 1;
              if (j >= 0 && j < z.length) jump(y, ev(z[j]));
              break;
            }
            case 'RANDOM':
              seed = x ? Math.trunc(ev(x)) >>> 0 : null;
              break;
            case 'DEF':
              fail('Procedure reached without a call');
            case 'PROC': {
              const def = procs[x];
              if (!def || def.params.length !== y.length) fail('Check procedure ' + x);
              const values = y.map(ev);
              enter('PROC', def.to);
              const frame = Object.create(null);
              locals.push(frame);
              def.params.forEach((key, i) => {
                frame[key] = empty(key);
                put(key, values[i]);
              });
              break;
            }
            case 'LOCAL': {
              if (!locals.length) fail('LOCAL outside procedure');
              x.forEach((k) => (locals[locals.length - 1][k] = empty(k)));
              break;
            }
            case 'RETURN':
            case 'ENDPROC': {
              const call = st.calls.pop();
              if (!call || call.kind !== (row.op === 'RETURN' ? 'GOSUB' : 'PROC'))
                fail('Unmatched ' + row.op);
              if (call.kind === 'PROC') locals.pop();
              st.loops = call.loops;
              st.pc = call.pc;
              break;
            }
            case 'REPEAT':
              break;
            case 'UNTIL':
              if (!ev(x)) st.pc = row.from + 1;
              break;
            case 'FOR': {
              const start = num(ev(y)),
                last = num(ev(z)),
                step = num(ev(w));
              put(x, start);
              if (!step) fail('Zero STEP');
              if (st.loops.length >= 128) fail('Loop stack full');
              if (!cbm && (start - last) * step > 0) st.pc = row.to + 1;
              else st.loops.push({ at, end: row.to, key: x, last, step });
              break;
            }
            case 'NEXT': {
              const f = st.loops[st.loops.length - 1];
              if (!f || f.at !== row.from || (x && x !== f.key)) fail('Unmatched NEXT');
              const val = get(f.key) + f.step;
              put(f.key, val);
              if ((val - f.last) * f.step <= 0) st.pc = f.at + 1;
              else st.loops.pop();
              break;
            }
            case 'DIM':
              dim(...ref(x));
              break;
            case 'RESTORE': {
              const n = x ? ev(x) : 0;
              st.cursor = data.findIndex((d) => d.no >= n);
              if (st.cursor < 0) st.cursor = data.length;
              break;
            }
            case 'LET':
            case 'INPUT':
            case 'GET':
            case 'READ': {
              const [k, indexes] = ref(x);
              if (row.op === 'INPUT') {
                if (indexes) offset(k, indexes);
                if (y) host.print(y);
                st.input = k;
                st.indexes = indexes;
                return st;
              }
              if (row.op === 'READ' && st.cursor >= data.length) fail('Out of DATA');
              put(
                k,
                row.op === 'READ' ? data[st.cursor++].value : row.op === 'GET' ? host.key() : ev(y),
                indexes,
              );
              break;
            }
            case 'PRINT': {
              const newline = ![';', ','].includes(x[x.length - 1]);
              const pos = y && y.map(ev);
              let str = '';
              for (const part of x) {
                if (part === ';') continue;
                if (part === ',') str += '    ';
                else if (part[0] === 'tab') {
                  const n = Math.trunc(num(ev(part[1])));
                  if (n < 0 || n > 255) fail('Invalid TAB column');
                  const cols = Targets[id].cols;
                  const start = pos ? pos[0] : host.column ? host.column() : carry.length;
                  const column = (start + str.length) % cols;
                  // Applesoft counts from 1. TRS-80 wraps the requested column.
                  const goal = apple ? n - 1 : trs ? n % cols : n;
                  str += ' '.repeat(Math.max(0, goal - column));
                } else str += String(ev(part));
              }
              if (host.write) host.write(str, newline, pos);
              carry = (carry + str).slice(-4096);
              if (newline) {
                host.print(carry);
                carry = '';
              }
              break;
            }
            case 'DRAW': {
              const args = y.map((v) => num(ev(v)));
              if (x === 'PAUSE' || x === 'BEEP') {
                if (x === 'BEEP') host.draw(x, args);
                st.delay = Math.max(1, Math.min(60000, args[0] * (x === 'PAUSE' ? 20 : 1000)));
                return st;
              }
              host.draw(x, args);
              break;
            }
          }
        } catch (e) {
          fail('Line ' + row.no + ': ' + e.message);
        }
      }
      return { done: true };
    }
    return { exec, get, input };
  }
  return { compile, machine, numberedLine };
})();
