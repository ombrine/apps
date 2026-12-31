/* Run with Ombrine's jsrun after basic.js and cartridge.js. */
(function(){
  function eq(a,b){if(a!==b)throw Error('Expected '+b+', got '+a);}
  function rejects(fn,substr){try{fn();}catch(e){if(e.message.indexOf(substr)!==-1)return;throw e;}throw Error('Missing error: '+substr);}
  var output=[], draws=[], buttons={}, vm=Basic.machine({print:function(s){output.push(s);},draw:function(k,a){draws.push([k,a]);},btn:function(n){return buttons[n];}});
  function run(src){return vm.exec(Basic.compile(src),'MAIN',100);}
  run('40 PRINT A\n30 GOTO 40\n10 A=2+3*4\n20 IF A=14 THEN A=A+1');eq(output.pop(),'15');
  var p=Basic.compile(Cartridge.examples.hello), state=vm.exec(p,'MAIN',100);eq(state.input,'NAME$');vm.input(state.input,'ADA');vm.exec(p,'MAIN',100,state);eq(output.join('|'),'HELLO, ADA|1 1|2 4|3 9|4 16|5 25');
  run('A = 0\nFOR I=3 TO 1 STEP -1\nFOR J=1 TO 2\nA=A+I\nNEXT J\nNEXT I\nFOR J=9 TO 2\nA=0\nNEXT J');eq(vm.get('A'),12);
  run(Cartridge.examples.pixels);eq(draws.length,14);
  rejects(function(){run('10 GOTO 10');},'BASIC 10: Instruction limit');
  rejects(function(){run('FOR X=1 TO 3\nNEXT B');},'NEXT does not match');
  rejects(function(){run('A=1/0');},'Division by zero');
  rejects(function(){run('10 PRINT 1\nA=2');},'do not mix');
  var d=Cartridge.demo(), round=Cartridge.decode(Cartridge.encode(d.code,d.sprites));eq(round.sprites[0][0],'000cc000');eq(round.code,d.code);
  rejects(function(){Cartridge.decode('{"format":"bogus"}');},'Expected a BASIC Arcade');
  p=Basic.compile(round.code);eq(p.game,true);vm.exec(p,'MAIN',100);buttons[3]=true;vm.exec(p,'UPDATE',100);eq(vm.get('X'),63);draws=[];vm.exec(p,'DRAW',100);eq(draws[draws.length-1][0],'SPR');
  run('OVER=1');buttons[4]=true;vm.exec(p,'UPDATE',100);eq(vm.get('OVER'),0);
  print('All runtime and cartridge checks passed');
}());
