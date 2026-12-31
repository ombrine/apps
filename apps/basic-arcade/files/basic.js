/* SPDX-License-Identifier: Apache-2.0 */
var Basic = (function () {
  'use strict';
  var binary = {'OR':1,'AND':2,'=':3,'<>':3,'<':3,'>':3,'<=':3,'>=':3,'+':4,'-':4,'*':5,'/':5,'MOD':5};
  var functions = {ABS:1,INT:1,RND:1,MIN:2,MAX:2,BTN:1,LEN:1,STR:1};
  var commands = {CLS:[0,1],PSET:[3,3],RECT:[5,5],SPR:[3,3],TEXT:[4,4]};
  function own(obj,k) {return Object.prototype.hasOwnProperty.call(obj,k);}
  function fail(s) {throw new Error(s);}
  function limit(v) {if(typeof v==='number' && !isFinite(v)) fail('Number out of range'); if(typeof v==='string' && v.length>2048) fail('String too long'); return v;}
  function num(v) {if(typeof v!=='number') fail('Expected a number'); return v;}
  function truth(v) {return !!v;}
  function lex(s) {
    var a=[], i=0;
    while(i<s.length) {
      var part=s.slice(i), m;
      if((m=/^\s+/.exec(part))) {i+=m[0].length; continue;}
      if(part[0]==="'") break;
      if((m=/^"((?:""|[^"])*)"/.exec(part))) a.push({kind:'lit',value:m[1].replace(/""/g,'"')});
      else if((m=/^(?:\d+(?:\.\d*)?|\.\d+)/.exec(part))) a.push({kind:'lit',value:limit(Number(m[0]))});
      else if((m=/^[A-Za-z_][A-Za-z_0-9]*\$?/.exec(part))) {var id=m[0].toUpperCase(); if(id==='REM' && a.length===0) break; a.push({kind:'id',value:id});}
      else if((m=/^(?:<=|>=|<>|[(),+*\/=<>-])/.exec(part))) a.push({kind:'op',value:m[0]});
      else fail('Unexpected character '+part[0]);
      i+=m[0].length; if(a.length>160) fail('Line is too complex');
    }
    return a;
  }
  function parse(s) {
    var t=lex(s), i=0;
    function peek(){return t[i] && t[i].kind!=='lit' ? t[i].value : '';}
    function take(k){if(peek()!==k)return false;i++;return true;}
    function need(k){if(!take(k))fail('Expected '+k);}
    function ident(){var q=t[i++];if(!q || q.kind!=='id')fail('Expected a variable');return q.value;}
    function args(){var a=[]; if(peek()===')' || i===t.length)return a; do {a.push(expr(1));} while(take(',')); return a;}
    function expr(p){
      var l, q;
      if(take('-')) l=['neg',expr(6)];
      else if(take('NOT')) l=['not',expr(3)];
      else if(take('(')){l=expr(1);need(')');}
      else if((q=t[i]) && q.kind==='lit'){i++;l=['lit',q.value];}
      else {
        var name=ident();
        if(!take('(')) l=['var',name];
        else if(own(functions,name)){
          var a=args();need(')');
          if(a.length!==functions[name])fail('Wrong argument count: '+name);
          l=['call',name,a];
        } else l=['index',name,subscripts(name)];
      }
      while(own(binary,peek()) && binary[peek()]>=p){var o=peek();i++;l=['bin',o,l,expr(binary[o]+1)];}return l;
    }
    function subscripts(name){
      if(own(functions,name))fail('Reserved function: '+name);
      var indexes=args();
      need(')');
      if(indexes.length<1||indexes.length>2)fail('Expected one or two dimensions for '+name);
      return indexes;
    }
    function stmt(inline){
      if(i===t.length) return ['nop'];
      var k=peek();
      if(k==='PRINT'){i++;return [k,args()];}
      if(own(commands,k)){i++;var a=args(), c=commands[k];if(a.length<c[0]||a.length>c[1])fail('Wrong argument count for '+k);return [k,a];}
      if(take('IF')){var test=expr(1);need('THEN');return ['IF',test,stmt(true)];}
      if(take('GOTO')){var line=t[i++];if(!line||line.kind!=='lit'||typeof line.value!=='number'||line.value%1!==0)fail('Expected a line number');return ['GOTO',line.value];}
      if(take('END'))return ['END'];
      if(!inline && take('FOR')){var v=ident();need('=');var start=expr(1);need('TO');var end=expr(1);return ['FOR',v,start,end,take('STEP')?expr(1):['lit',1]];}
      if(!inline && take('NEXT'))return ['NEXT',i<t.length?ident():null];
      if(k==='DIM' && t[i+1] && t[i+1].kind==='id'){
        i++;
        var array=ident();
        need('(');
        return ['DIM',array,subscripts(array)];
      }
      if(!inline && take('INPUT')){
        var target=ident();
        return ['INPUT',target,take('(')?subscripts(target):null];
      }
      var hasLet=take('LET');if(!hasLet && !t[i])fail('Expected a statement');
      var key=ident(), indexes=take('(')?subscripts(key):null;need('=');return ['LET',key,expr(1),indexes];
    }
    var out=stmt(false);if(i!==t.length)fail('Unexpected text near '+t[i].value);return out;
  }
  function compile(source) {
    if(source.length>24000)fail('Program exceeds 24,000 characters');
    var sections={MAIN:[],UPDATE:[],DRAW:[]}, active='MAIN', declared={}, labels={}, hasNumber=false;
    var rows=source.replace(/\r/g,'').split('\n');
    if(rows.length>650)fail('Program exceeds 650 lines');
    rows.forEach(function (raw,n) {
      var s=raw.trim(), m, label=null;
      if(s.length>512)fail('Line '+(n+1)+': too long');
      if(!s || /^('|REM(?:\s|$))/i.test(s))return;
      if((m=/^SUB\s+(UPDATE|DRAW)$/i.exec(s))){var name=m[1].toUpperCase();if(active!=='MAIN'||declared[name]||hasNumber)fail('Line '+(n+1)+': unexpected SUB');active=name;declared[name]=true;return;}
      if(/^END\s+SUB$/i.test(s)){if(active==='MAIN')fail('Line '+(n+1)+': no SUB to end');active='MAIN';return;}
      if((m=/^(\d+)\s+(.*)$/.exec(s))){label=Number(m[1]);if(label<1||label>99999||active!=='MAIN'||declared.UPDATE||declared.DRAW)fail('Line '+(n+1)+': invalid numbered line');hasNumber=true;}
      try {sections[active].push({op:parse(m?m[2]:s),line:n+1,label:label});}catch(e){fail('Line '+(n+1)+': '+e.message);}
    });
    if(active!=='MAIN')fail('Missing END SUB');
    if(hasNumber){sections.MAIN.forEach(function(r){if(r.label===null)fail('Line '+r.line+': do not mix numbered and unnumbered code');});sections.MAIN.sort(function(a,b){return a.label-b.label;});}
    Object.keys(sections).forEach(function(k){var stack=[];sections[k].forEach(function(row,i){var op=row.op;if(row.label!==null){if(own(labels,row.label))fail('Duplicate line '+row.label);labels[row.label]=i;}if(op[0]==='FOR')stack.push(i);if(op[0]==='NEXT'){var start=stack.pop();if(start===undefined || (op[1] && op[1]!==sections[k][start].op[1]))fail('Line '+row.line+': NEXT does not match FOR');sections[k][start].end=i;row.start=start;}});if(stack.length)fail('Line '+sections[k][stack[0]].line+': missing NEXT');});
    return {sections:sections,labels:labels,game:!!(declared.UPDATE||declared.DRAW)};
  }
  function machine(host) {
    var vars=Object.create(null), count=0;
    function get(k){return own(vars,k)?vars[k]:k.slice(-1)==='$'?'':0;}
    var arrays=Object.create(null), cells=0, maxCells=4096;
    function checked(k,v){
      if(k.slice(-1)==='$'){if(typeof v!=='string')fail('Expected text for '+k);}
      else num(v);
      return limit(v);
    }
    function dimension(k,bounds){
      if(own(arrays,k))fail('Already dimensioned: '+k);
      var size=1;
      for(var i=0;i<bounds.length;i++){
        var upper=bounds[i];
        if(!Number.isInteger(upper)||upper<0)fail('Expected a nonnegative integer bound for '+k);
        size*=upper+1;
        if(size>maxCells-cells)fail('Array limit of '+maxCells+' cells exceeded');
      }
      arrays[k]={bounds:bounds,data:new Array(size).fill(k.slice(-1)==='$'?'':0)};
      cells+=size;
    }
    // Inclusive upper bounds. The last index varies fastest.
    function offset(k,indexes){
      var a=arrays[k];
      if(!a)fail('Use DIM before accessing '+k);
      if(indexes.length!==a.bounds.length)fail('Wrong number of indexes for '+k);
      var pos=0;
      for(var i=0;i<indexes.length;i++){
        var n=indexes[i];
        if(!Number.isInteger(n)||n<0||n>a.bounds[i])fail('Index out of bounds: '+k+'('+indexes.join(',')+')');
        pos=pos*(a.bounds[i]+1)+n;
      }
      return pos;
    }
    function element(k,indexes){
      var pos=offset(k,indexes);
      return arrays[k].data[pos];
    }
    function put(k,v,indexes){
      if(indexes){
        var pos=offset(k,indexes);
        arrays[k].data[pos]=checked(k,v);
        return;
      }
      var value=checked(k,v);
      if(!own(vars,k)){
        if(count>=512)fail('Too many variables');
        count++;
      }
      vars[k]=value;
    }
    function ev(e){
      var tag=e[0], k=e[1], a,b;
      if(tag==='index')return element(k,e[2].map(ev));
      if(tag==='lit')return k;if(tag==='var')return get(k);if(tag==='neg')return -num(ev(k));if(tag==='not')return +!truth(ev(k));
      if(tag==='call'){a=ev(e[2][0]);if(e[2].length>1)b=ev(e[2][1]);switch(k){case 'ABS':return Math.abs(num(a));case 'INT':return Math.floor(num(a));case 'RND':return Math.floor(Math.random()*Math.max(0,Math.floor(num(a))));case 'MIN':return Math.min(num(a),num(b));case 'MAX':return Math.max(num(a),num(b));case 'BTN':return +!!host.btn(num(a));case 'LEN':return String(a).length;case 'STR':return String(a);}}
      a=ev(e[2]);if(k==='AND')return +(truth(a)&&truth(ev(e[3])));if(k==='OR')return +(truth(a)||truth(ev(e[3])));b=ev(e[3]);
      switch(k){case '=':return +(a===b);case '<>':return +(a!==b);case '<':return +(a<b);case '>':return +(a>b);case '<=':return +(a<=b);case '>=':return +(a>=b);case '+':return limit(a+b);case '-':return limit(num(a)-num(b));case '*':return limit(num(a)*num(b));case '/':case 'MOD':if(num(b)===0)fail('Division by zero');return limit(k==='/'?num(a)/b:num(a)%b);}
    }
    function exec(program,section,budget,state){
      var rows=program.sections[section], pc=state?state.pc:0, loops=state?state.loops:[], remaining=budget;
      function act(op){var k=op[0]; if(k==='nop')return;if(k==='IF'){if(truth(ev(op[1])))return act(op[2]);return;}
        if(k==='DIM'){dimension(op[1],op[2].map(ev));return;}
        if(k==='LET'){var indexes=op[3]&&op[3].map(ev);put(op[1],ev(op[2]),indexes);return;}if(k==='END')return 'end';
        if(k==='GOTO'){if(section!=='MAIN'||!own(program.labels,op[1]))fail('No line '+op[1]);pc=program.labels[op[1]];while(loops.length&&(pc<=loops[loops.length-1].start||pc>loops[loops.length-1].next))loops.pop();return;}
        if(k==='PRINT'){host.print(op[1].map(ev).join(' '));return;}if(k==='INPUT')return 'input';host.draw(k,op[1].map(ev));}
      while(pc<rows.length){var at=pc++,r=rows[at],o=r.op;
        try {if(--remaining<0)fail('Instruction limit reached (check for an infinite loop)');
          if(o[0]==='FOR'){var start=num(ev(o[2])), end=num(ev(o[3])), step=num(ev(o[4]));if(!step)fail('STEP cannot be zero');put(o[1],start);if((step>0&&start>end)||(step<0&&start<end))pc=r.end+1;else loops.push({start:at,next:r.end,key:o[1],end:end,step:step});}
          else if(o[0]==='NEXT'){var f=loops[loops.length-1];if(!f||f.start!==r.start)fail('NEXT reached without FOR');var v=num(get(f.key))+f.step;put(f.key,v);if(f.step>0?v<=f.end:v>=f.end)pc=f.start+1;else loops.pop();}
          else {var outcome=act(o);if(outcome==='end')return {done:true,halt:true};if(outcome==='input'){if(section!=='MAIN')fail('INPUT is only allowed in the main program');
            var indexes=o[2]&&o[2].map(ev);
            if(indexes)offset(o[1],indexes);
            return {pc:pc,loops:loops,input:o[1],indexes:indexes};}}
        }catch(e){fail((r.label===null?'Line '+r.line:'BASIC '+r.label)+': '+e.message);}
      }
      return {done:true};
    }
    function input(k,s,indexes){if(k.slice(-1)==='$') put(k,s,indexes);else {if(!s.trim()||!isFinite(Number(s)))fail('Enter a number for '+k);put(k,Number(s),indexes);}}
    return {exec:exec,input:input,get:get,element:element};
  }
  return {compile:compile,machine:machine};
}());
