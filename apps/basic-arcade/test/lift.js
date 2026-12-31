(function(){
  var cart=Cartridge.decode(JSON.stringify(GemLift)), p=Basic.compile(cart.code);
  var keys=[], vm;
  function check(ok,msg){if(!ok)throw Error(msg);}
  function step(input){
    keys=input;
    vm.exec(p,'UPDATE',1600);
    vm.exec(p,'DRAW',1600);
    for(var i=0;i<6;i++){
      var h=vm.element('H',[i]);
      check(h>=0&&h<=12,'height');
      for(var j=0;j<h;j++){
        var gem=vm.element('BOARD',[i,j]);
        check(gem>=1&&gem<=3,'empty gem');
      }
    }
  }
  function setup(src){
    vm=Basic.machine({btn:function(i){return keys.indexOf(i)>=0;},draw:function(k,a){
      if(k==='SPR')check(a[0]>=1&&a[0]<=3&&a[1]>=0&&a[1]<=120&&a[2]>=0&&a[2]<=120,'sprite bounds');
    }});
    vm.exec(p,'MAIN',18000);step([]);
    vm.exec(Basic.compile(src),'MAIN',100);
  }
  setup('X=0\nR=1');step([4]);check(vm.get('X')===1&&vm.get('R')===2,'wall turn');
  setup('H(2)=1\nBOARD(2,0)=1');step([1]);check(vm.element('H',[2])===2&&vm.element('H',[3])===1,'split');
  setup('H(2)=2\nBOARD(2,0)=1\nBOARD(2,1)=1\nA=1');step([1]);check(vm.get('SCORE')===62&&vm.element('H',[2])===0,'triple');
  setup('H(2)=2\nBOARD(2,0)=1\nBOARD(2,1)=1\nR=1\nA=2\nB=1');step([1]);check(vm.element('H',[2])===1&&vm.element('BOARD',[2,0])===2,'buried triple');
  setup('R=1\nH(0)=2\nH(1)=2\nH(3)=2\nH(4)=2\nH(5)=2\nBOARD(0,0)=1\nBOARD(0,1)=2\nBOARD(1,0)=1\nBOARD(1,1)=2\nBOARD(3,0)=1\nBOARD(3,1)=2\nBOARD(4,0)=1\nBOARD(4,1)=2\nBOARD(5,0)=1\nBOARD(5,1)=2');
  step([1]);check(vm.get('SCORE')===202&&vm.element('H',[0])===0,'double');
  setup('H(2)=12\nFOR J=0 TO 11\nBOARD(2,J)=1+J MOD 3\nNEXT J\nNEWPAIR=1');step([]);check(vm.get('OVER'),'loss');
  step([4]);check(!vm.get('OVER')&&!vm.element('H',[2]),'retry');
  for(var i=0;i<1500;i++)step(i%2?[1,i%5]:[]);
  print('Gem Lift checks passed');
}());
