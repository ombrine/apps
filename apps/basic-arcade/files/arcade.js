/* SPDX-License-Identifier: Apache-2.0 */
(function () {
  'use strict';
  function $(id) {
    return document.getElementById(id);
  }
  var code = $('source'),
    cart = $('cartText'),
    line = $('line'),
    log = $('log'),
    ctx = $('screen').getContext('2d');
  var held = {},
    pulses = {},
    keys = {},
    sprites = Cartridge.demo().sprites,
    slot = 0,
    color = 12,
    cells = [],
    colors = Cartridge.colors,
    palette = [];
  var vm,
    program,
    pending = null,
    running = false,
    timer = null,
    output = [],
    storage = 'basic-arcade.work.v1';
  var muted = false,
    target = 'arcade',
    drafts = Object.create(null),
    keyBuffer = [],
    activeExample = null,
    audio,
    voice;
  function tone(op, a) {
    if (!window.AudioContext) {
      muted = true;
      status('Audio unavailable');
      return;
    }
    try {
      if (!audio) audio = new AudioContext();
      if (voice) voice.stop();
      voice = audio.createOscillator();
      var gain = audio.createGain(),
        beep = op === 'BEEP';
      var hz = beep ? 261.626 * Math.pow(2, a[1] / 12) : 123.47 * Math.pow(2, a[2] / 48);
      voice.frequency.value = Math.min(10000, Math.max(20, hz));
      gain.gain.value = 0.05;
      voice.connect(gain);
      gain.connect(audio.destination);
      voice.start();
      voice.stop(audio.currentTime + Math.max(0.01, Math.min(5, beep ? a[0] : a[3] / 20)));
    } catch (e) {
      muted = true;
      status('Audio unavailable');
    }
  }
  function compile(s) {
    return target === 'arcade' ? Basic.compile(s) : Classic.compile(s, target);
  }
  function enqueueKey(k) {
    if (running && target !== 'arcade' && keyBuffer.length < 32) keyBuffer.push(k);
  }
  function readKey() {
    return keyBuffer.shift() || '';
  }
  function playView(active) {
    document.body.classList.toggle('playing', active);
    $('view').textContent = active ? 'Editor' : 'Play view';
    $('view').setAttribute('aria-pressed', String(active));
    clearInput();
    window.scrollTo(0, 0);
  }
  $('view').onclick = function () {
    playView(!document.body.classList.contains('playing'));
  };
  function status(s) {
    $('status').textContent = s;
  }
  function print(s) {
    output.push(String(s).slice(0, 4096));
    if (output.length > 100) output.shift();
    log.textContent = output.join('\n');
    log.scrollTop = log.scrollHeight;
  }
  function clearLog() {
    output = [];
    log.textContent = '';
  }
  function show(name) {
    var tabs = document.querySelectorAll('button[data-panel]');
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i],
        p = t.getAttribute('data-panel');
      $('panel-' + p).hidden = p !== name;
      t.setAttribute('aria-pressed', String(p === name));
    }
  }
  function integer(v) {
    if (typeof v !== 'number' || !isFinite(v)) throw new Error('Expected a number');
    return Math.max(-65536, Math.min(65536, Math.floor(v)));
  }
  function col(v) {
    var c = integer(v);
    if (c < 0 || c > 15) throw new Error('Color must be 0–15');
    return colors[c];
  }
  function draw(op, a) {
    if (!ctx) return;
    if (op === 'CLS') {
      ctx.fillStyle = col(a.length ? a[0] : 0);
      ctx.fillRect(0, 0, 128, 128);
      return;
    }
    var x, y;
    if (op === 'SPR') {
      var n = integer(a[0]);
      if (n < 0 || n > 7) throw new Error('Sprite must be 0–7');
      x = integer(a[1]);
      y = integer(a[2]);
      if (x < -7 || y < -7 || x > 127 || y > 127) return;
      for (var h = 0; h < 8; h++)
        for (var w = 0; w < 8; w++) {
          var p = parseInt(sprites[n][h][w], 16);
          if (p) {
            ctx.fillStyle = colors[p];
            ctx.fillRect(x + w, y + h, 1, 1);
          }
        }
      return;
    }
    x = integer(a[0]);
    y = integer(a[1]);
    if (op === 'TEXT') {
      ctx.fillStyle = col(a[3]);
      ctx.font = '8px monospace';
      ctx.textBaseline = 'top';
      ctx.fillText(String(a[2]).slice(0, 96), x, y);
      return;
    }
    if (op === 'PSET') {
      ctx.fillStyle = col(a[2]);
      ctx.fillRect(x, y, 1, 1);
      return;
    }
    if (op === 'RECT') {
      ctx.fillStyle = col(a[4]);
      ctx.fillRect(x, y, integer(a[2]), integer(a[3]));
    }
  }
  function clearInput() {
    keyBuffer.length = 0;
    held = {};
    pulses = {};
    keys = {};
    var ids = ['left', 'up', 'down', 'right', 'fire'];
    ids.forEach(function (id) {
      $(id).classList.remove('held');
    });
  }
  function stop(s) {
    if (voice) {
      try {
        voice.stop();
      } catch (e) {}
      voice = null;
    }
    running = false;
    pending = null;
    if (timer !== null) {
      clearInterval(timer);
      clearTimeout(timer);
      timer = null;
    }
    clearInput();
    status(s || 'Stopped');
  }
  function report(e) {
    playView(false);
    stop(e.message);
    print('! ' + e.message);
  }
  function fresh() {
    clearLog();
    var screen = $('screen');
    screen.style.aspectRatio = '';
    if (target !== 'arcade') {
      var display = VintageDisplay(screen, target, readKey, tone);
      display.print = print;
      vm = Classic.machine(display, target);
      return;
    }
    screen.width = screen.height = 128;
    screen.style.borderColor = '';
    screen.setAttribute('aria-label', '128 by 128 game screen');
    draw('CLS', []);
    vm = Basic.machine({
      print: print,
      draw: draw,
      btn: function (n) {
        return !!(held[n] || keys[n] || (pulses[n] || 0) > Date.now());
      },
    });
  }
  function tick() {
    if (!running) return;
    try {
      vm.exec(program, 'UPDATE', 1600);
      vm.exec(program, 'DRAW', 1600);
    } catch (e) {
      report(e);
    }
  }
  function continuation(result) {
    if (target !== 'arcade' && !result.done && !result.input) {
      if (!running) status('Running');
      running = true;
      timer = setTimeout(function () {
        timer = null;
        if (!running) return;
        try {
          continuation(vm.exec(program, 'MAIN', 200, result));
        } catch (err) {
          report(err);
        }
      }, result.delay || 8);
      return;
    }
    running = false;
    if (result.input) {
      playView(false);
      pending = result;
      var label = result.input + (result.indexes ? '(' + result.indexes.join(',') + ')' : '');
      status('INPUT ' + label + ' — answer in Prompt');
      print(label + '?');
      show('prompt');
      line.focus();
      return;
    }
    pending = null;
    if (!result.halt && program.game) {
      status('Running at 30 Hz');
      running = true;
      tick();
      if (running) timer = setInterval(tick, 1000 / 30);
    } else status(muted ? 'Finished · audio unavailable' : 'Finished');
  }
  function run() {
    muted = false;
    stop();
    $('screen').focus();
    fresh();
    try {
      program = compile(code.value);
      continuation(vm.exec(program, 'MAIN', target === 'arcade' ? 18000 : 200));
      if (target === 'arcade' && !program.game && output.length) {
        playView(false);
        show('prompt');
      }
    } catch (e) {
      report(e);
      show('prompt');
    }
  }
  function setNumber(n, s) {
    var rows = code.value.replace(/\r/g, '').split('\n'),
      list = {};
    for (var i = 0; i < rows.length; i++) {
      if (!rows[i].trim()) continue;
      var m = target === 'arcade' ? /^\s*(\d+)\s+(.*)$/.exec(rows[i]) : Classic.numberedLine(rows[i]);
      if (!m) throw new Error('Numbered prompt edits need a numbered listing. Use NEW first.');
      list[Number(m[1])] = m[2];
    }
    if (n < 1 || n > 99999) throw new Error('Line number must be 1–99999');
    if (s) list[n] = s;
    else delete list[n];
    var updated = Object.keys(list)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      })
      .map(function (k) {
        return k + ' ' + list[k];
      })
      .join('\n');
    if (updated.length > 24000 || Object.keys(list).length > 650)
      throw new Error('Program is full');
    code.value = updated;
    status('Edited line ' + n + ' (Run applies edits)');
  }
  function enter(e) {
    e.preventDefault();
    var text = line.value;
    line.value = '';
    print('> ' + text);
    if (pending) {
      var state = pending;
      try {
        vm.input(state.input, text, state.indexes);
      } catch (err) {
        print('! ' + err.message);
        return;
      }
      try {
        if (target !== 'arcade') $('screen').focus();
        continuation(vm.exec(program, 'MAIN', target === 'arcade' ? 18000 : 200, state));
      } catch (err) {
        report(err);
      }
      return;
    }
    var s = text.trim(),
      m;
    if (!s) return;
    try {
      switch (s.toUpperCase()) {
        case 'RUN':
          run();
          return;
        case 'LIST':
          // Keep the entire listing as one bounded entry in the console history.
          output = ['> LIST', code.value];
          log.textContent = output.join('\n');
          log.scrollTop = 0;
          return;
        case 'STOP':
          stop();
          return;
        case 'NEW':
          if (
            !code.value ||
            window.confirm('Clear the current listing? Your local save is unchanged.')
          ) {
            stop();
            code.value = '';
            activeExample = null;
            $('example').value = '';
            $('tip').hidden = true;
            fresh();
            status('New listing');
          }
          return;
      }
      m = target === 'arcade' ? /^(\d+)(?:\s+(.*))?$/.exec(s) : Classic.numberedLine(s);
      if (m) {
        setNumber(Number(m[1]), m[2]);
        return;
      }
      if (target !== 'arcade' && running) throw Error('Stop before entering commands');
      var out = vm.exec(compile(s), 'MAIN', 1600);
      if (target !== 'arcade' && !out.done && !out.input) throw Error('Use RUN for long programs');
      if (out.input) print('! INPUT is for program listings');
    } catch (err) {
      print('! ' + err.message);
    }
  }
  function renderSprite() {
    for (var i = 0; i < 64; i++) {
      var p = parseInt(sprites[slot][Math.floor(i / 8)][i % 8], 16);
      cells[i].style.backgroundColor = colors[p];
      cells[i].textContent = p === 0 ? '·' : '';
      cells[i].setAttribute(
        'aria-label',
        'Pixel ' + ((i % 8) + 1) + ', ' + (Math.floor(i / 8) + 1) + ', color ' + p,
      );
    }
    for (var j = 0; j < 16; j++) palette[j].setAttribute('aria-pressed', String(j === color));
  }
  function localSave() {
    try {
      var s = Cartridge.encode(code.value, sprites, target);
      Cartridge.decode(s);
      localStorage.setItem(storage, s);
      status('Saved on this device');
    } catch (e) {
      status('Not saved: ' + e.message);
    }
  }
  function load(p, msg) {
    stop();
    var id = p.target || 'arcade',
      d = Targets[id],
      arc = id === 'arcade';
    if (dataLoaded && target !== id)
      drafts[target] = {
        target: target,
        code: code.value,
        sprites: sprites,
        example: activeExample,
      };
    target = id;
    document.body.classList.toggle('classic', !arc);
    $('target').value = id;
    $('targetInfo').textContent = d.width + ' × ' + d.height + (arc ? '' : ' · Experimental');
    $('footer').textContent = d.name + ' / OFFLINE · NO NETWORK';
    $('spriteTab').hidden = $('arcadeManual').hidden = !arc;
    $('vintageManual').hidden = arc;
    activeExample = p.example || null;
    const menu = $('example');
    menu.replaceChildren(new Option('Choose a listing…', ''));
    for (const entry of library(id)) menu.appendChild(new Option(entry.title, entry.title));
    menu.value = activeExample ? activeExample.title : '';
    $('tip').textContent = activeExample ? activeExample.hint : '';
    $('tip').hidden = !$('tip').textContent;
    $('controls').textContent = arc
      ? 'ARROWS / WASD • SPACE / Z'
      : 'KEYBOARD • PAD SENDS A W S D SPACE';
    if (!arc) {
      $('machineName').textContent = d.name;

      $('sample').textContent = d.code;
      $('guide').textContent = d.help;
      $('missing').textContent = d.limits;
    }
    $('agentText').value = arc
      ? Cartridge.brief
      : 'Return a BASIC Arcade version 2 JSON cartridge with format "basic-arcade", target "' +
        id +
        '" and code as a plain string. Keep sprites unchanged. Use numbered ' +
        d.name +
        ' statements. ' +
        d.help +
        ' ' +
        d.limits;
    code.value = p.code;
    sprites = p.sprites;
    cart.value = '';
    line.value = '';
    fresh();
    renderSprite();
    show('code');
    status(msg);
    dataLoaded = true;
  }
  var dataLoaded = false;
  Object.keys(Targets).forEach(function (id) {
    var option = document.createElement('option');
    option.value = id;
    option.textContent = Targets[id].name;
    $('target').appendChild(option);
  });
  function library(id) {
    const d = Targets[id];
    const list = Examples[id].map(([title, hint, code]) => ({ title, hint, code }));
    if (id === 'arcade') {
      list.unshift(
        {
          title: 'Dodge',
          key: 'dodge',
          hint: 'Steer with left and right. Space restarts after a collision.',
        },
        { title: 'Gem Lift', key: 'lift', hint: 'A or D to move, space to turn and up to drop.' },
      );
      for (const [key, title] of [
        ['arrays', 'DIM color grid'],
        ['hello', 'Hello & INPUT'],
        ['pixels', 'Pixel loops'],
        ['game', 'Moving square'],
      ])
        list.push({ key, title, hint: '' });
    } else list.unshift({ title: d.title, code: d.code, hint: '' });
    return list;
  }
  function sample(id, entry) {
    const p =
      entry.key === 'dodge'
        ? Cartridge.demo()
        : entry.key === 'lift'
          ? Cartridge.decode(JSON.stringify(GemLift))
          : { code: entry.code || Cartridge.examples[entry.key], sprites: Cartridge.sprites() };
    p.target = id;
    p.example = {
      title: entry.title,
      hint: entry.hint,
      original: Cartridge.encode(p.code, p.sprites, id),
    };
    return p;
  }
  function starter(id) {
    return sample(id, library(id)[0]);
  }
  $('target').onchange = function () {
    const id = this.value;
    if (id !== target) load(drafts[id] || starter(id), Targets[id].name + ' ready — press Run');
  };
  function allowReplace() {
    const current = Cartridge.encode(code.value, sprites, target);
    if (activeExample && activeExample.original === current) return true;
    if (!code.value && JSON.stringify(sprites) === JSON.stringify(Cartridge.sprites())) return true;
    try {
      if (localStorage.getItem(storage) === current) return true;
    } catch (e) {}
    return window.confirm('Replace the working project? Your local save is unchanged.');
  }
  function choose(entry) {
    if (!entry || !allowReplace()) {
      $('example').value = activeExample ? activeExample.title : '';
      return;
    }
    load(sample(target, entry), entry.title + ' ready — press Run');
    window.scrollTo(0, 0);
  }
  $('loadSample').onclick = function () {
    choose(library(target)[0]);
  };
  $('classicClear').onclick = function () {
    if (allowReplace()) load({ target, code: '', sprites: Cartridge.sprites() }, 'New listing');
  };
  function loadExample(k) {
    choose(library(target).find((entry) => entry.key === k));
  }
  $('example').onchange = function () {
    choose(library(target).find((entry) => entry.title === this.value));
  };
  function selectText(t) {
    t.focus();
    try {
      t.select();
    } catch (e) {}
    try {
      t.setSelectionRange(0, t.value.length);
    } catch (e) {}
  }
  function bindInput(id, n) {
    var b = $(id),
      active = null;
    function down(e) {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      active = e.pointerId;
      if (b.setPointerCapture) {
        try {
          b.setPointerCapture(e.pointerId);
        } catch (err) {}
      }
      enqueueKey('AWSD '[n]);
      held[n] = true;
      pulses[n] = Date.now() + 78;
      b.classList.add('held');
    }
    function up(e) {
      if (e.pointerId !== active) return;
      active = null;
      held[n] = false;
      b.classList.remove('held');
    }
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
    b.addEventListener('pointerleave', up);
    b.addEventListener('click', function (e) {
      if (e.detail === 0 && !pulses[n]) enqueueKey('AWSD '[n]);
      if (e.detail === 0 || Date.now() > (pulses[n] || 0) + 100) pulses[n] = Date.now() + 100;
    });
  }
  ['left', 'up', 'down', 'right', 'fire'].forEach(bindInput);
  var keyMap = {
    arrowleft: 0,
    a: 0,
    arrowup: 1,
    w: 1,
    arrowdown: 2,
    s: 2,
    arrowright: 3,
    d: 3,
    ' ': 4,
    z: 4,
  };
  function isGameKey(k) {
    return Object.prototype.hasOwnProperty.call(keyMap, k);
  }
  window.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase(),
      target = e.target;
    if (k === 'enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (!e.repeat) run();
      return;
    }
    if (k === 'escape' && (running || pending)) {
      e.preventDefault();
      stop();
      return;
    }
    if (
      !running ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target && target.tagName ? target.tagName : '')
    )
      return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (program.id) {
      if (k.startsWith('arrow') && isGameKey(k)) enqueueKey('AWSD'[keyMap[k]]);
      else if (k.length === 1) enqueueKey(program.id === 'c64' ? e.key.toUpperCase() : e.key);
    }
    if (!isGameKey(k)) return;
    e.preventDefault();
    keys[keyMap[k]] = true;
  });
  window.addEventListener('keyup', function (e) {
    var k = (e.key || '').toLowerCase();
    if (isGameKey(k)) keys[keyMap[k]] = false;
  });
  window.addEventListener('blur', clearInput);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearInput();
  });
  var tabs = document.querySelectorAll('button[data-panel]');
  for (var i = 0; i < tabs.length; i++)
    tabs[i].addEventListener('click', function () {
      show(this.getAttribute('data-panel'));
    });
  var samples = document.querySelectorAll('button[data-example]');
  for (var j = 0; j < samples.length; j++)
    samples[j].addEventListener('click', function () {
      loadExample(this.getAttribute('data-example'));
    });
  for (var s = 0; s < 8; s++) {
    var opt = document.createElement('option');
    opt.value = String(s);
    opt.textContent = String(s);
    $('slot').appendChild(opt);
  }
  $('slot').addEventListener('change', function () {
    slot = Number(this.value);
    renderSprite();
  });
  for (var ci = 0; ci < 64; ci++)
    (function (i) {
      var b = document.createElement('button');
      b.addEventListener('click', function () {
        var y = Math.floor(i / 8),
          x = i % 8,
          r = sprites[slot][y];
        sprites[slot][y] = r.slice(0, x) + color.toString(16) + r.slice(x + 1);
        renderSprite();
      });
      $('pixels').appendChild(b);
      cells.push(b);
    })(ci);
  colors.forEach(function (c, i) {
    var b = document.createElement('button');
    b.textContent = i;
    b.style.backgroundColor = c;
    b.style.color = i < 6 ? 'white' : 'black';
    b.setAttribute('aria-label', 'Color ' + i + (i === 0 ? ', transparent' : ''));
    b.addEventListener('click', function () {
      color = i;
      renderSprite();
    });
    $('palette').appendChild(b);
    palette.push(b);
  });
  $('clearSprite').addEventListener('click', function () {
    sprites[slot] = Cartridge.sprites()[slot];
    renderSprite();
  });
  $('run').addEventListener('click', run);
  $('stop').addEventListener('click', function () {
    stop();
  });
  $('save').addEventListener('click', localSave);
  $('console').addEventListener('submit', enter);
  $('export').addEventListener('click', function () {
    cart.value = Cartridge.encode(code.value, sprites, target);
    status('Current cartridge shown as text');
  });
  $('select').addEventListener('click', function () {
    selectText(cart);
  });
  $('selectBrief').addEventListener('click', function () {
    selectText($('agentText'));
  });
  $('import').addEventListener('click', function () {
    try {
      var p = Cartridge.decode(cart.value);
      if (allowReplace()) {
        load(p, 'Cartridge loaded — review before running');
        show('code');
      }
    } catch (e) {
      status('Not loaded: ' + e.message);
    }
  });
  $('agentText').value = Cartridge.brief;
  var start = starter('arcade'),
    message = 'Dodge ready — press Run';
  try {
    var saved = localStorage.getItem(storage);
    if (saved) {
      start = Cartridge.decode(saved);
      message = 'Local project ready — press Run';
    }
  } catch (e) {
    message = 'Could not read local project; Dodge ready';
  }
  load(start, message);
  if (target === 'arcade') {
    draw('CLS', [1]);
    draw('TEXT', [17, 53, 'BASIC ARCADE', 10]);
    draw('TEXT', [23, 68, 'PRESS RUN', 7]);
  }
})();
