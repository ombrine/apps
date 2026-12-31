(function(){
  var output=[],vm=Basic.machine({print:function(s){output.push(s);}});
  function run(src){return vm.exec(Basic.compile(src),'MAIN',1000);}
  function check(ok,msg){if(!ok)throw Error(msg);}
  function rejects(src,msg){
    try{run(src);}catch(e){if(e.message.indexOf(msg)>=0)return;throw e;}
    throw Error('Should reject '+src);
  }
  run('10 N=2\n20 DIM A(N)\n30 DIM Tile$(1,2)\n40 PRINT A(0),LEN(Tile$(1,2))');
  check(output.pop()==='0 0','defaults');
  run('LET A(2)=1\nTile$(a(2),MAX(0,N))="GEM"\nIF A(2) THEN A(0)=9\nPRINT A(0),tile$(1,2),LEN(Tile$(0,2))');
  check(output.pop()==='9 GEM 0','indexed expressions');
  var p=Basic.compile('FOR I=0 TO 1\nINPUT Tile$(I,1)\nNEXT I\nINPUT A(1)\nPRINT Tile$(0,1)+Tile$(1,1),A(1)');
  var state;
  ['A','B','42'].forEach(function(value){
    state=vm.exec(p,'MAIN',100,state);
    vm.input(state.input,value,state.indexes);
  });
  vm.exec(p,'MAIN',100,state);
  check(output.pop()==='AB 42','resume indexed INPUT');
  rejects('PRINT MISSING(0)','Use DIM');
  rejects('DIM A(2)','Already dimensioned');
  rejects('DIM BTN(1)','Reserved function');
  rejects('DIM BAD(1,2,3)','one or two');
  rejects('DIM BAD(-1)','nonnegative');
  rejects('DIM BAD(1.5)','integer');
  rejects('DIM BAD(4096)','4096');
  rejects('DIM BAD(64,64)','4096');
  rejects('A(0,0)=1','Wrong number');
  rejects('INPUT A(3)','out of bounds');
  rejects('50 PRINT A(-1)','BASIC 50: Index out of bounds');
  rejects('A(0.1)=1','out of bounds');
  rejects('A(1)="bad"','Expected a number');
  rejects('Tile$(0,0)=1','Expected text');
  run('DIM REST(4086)');
  rejects('DIM EXTRA(0)','4096');
  vm=Basic.machine({});
  run('DIM GRID(63,63)\nGRID(63,63)=8');
  check(vm.element('GRID',[63,63])===8,'last cell');
  var colors=[];
  vm=Basic.machine({draw:function(k,a){if(k==='RECT')colors.push(a[4]);}});
  run(Cartridge.examples.arrays);
  check(colors.join(',')==='0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15','color grid');
  print('DIM checks passed');
}());
