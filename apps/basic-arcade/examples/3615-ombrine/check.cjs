// Exercise the BASIC listing in the unmodified release 7 VM.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
process.chdir(__dirname);
for (const name of ['targets','classic','cartridge']) {
  vm.runInThisContext(fs.readFileSync('../../files/'+name+'.js','utf8'));
}
const code = fs.readFileSync('3615-Ombrine.bas','utf8');
if (process.argv[2]) assert.equal(Cartridge.decode(fs.readFileSync(process.argv[2],'utf8')).code,code);
const program = Classic.compile(code,'c64');
let mem = [], queue = [], st, reads;
const machine = Classic.machine({
  print(){},
  write(t){if(t.includes('\x93'))mem=[]},
  key(){reads++;return queue.shift()||''},
  draw(op,[a,b]){
    assert.equal(op,'POKE');
    assert.ok((a>=1024&&a<2024)||(a>=55296&&a<56296)||a===53280||a===53281);
    assert.ok(b>=0&&b<=255);
    mem[a]=b;
  }
},'c64');
function run(s='',expect='OMBRINE'){
  queue.push(...s);
  reads=0;
  for(let i=0;i<2000;i++){
    st=machine.exec(program,'MAIN',200,st);
    assert.ok(!st.done);
    if(!queue.length&&reads>s.length+2){
      const text=Array.from({length:25},(_,y)=>Array.from({length:40},(_,x)=>
        String.fromCharCode(mem[1024+y*40+x]||32)).join('')).join('\n');
      assert.ok(text.includes(expect),s+' expected '+expect+'\n'+text);
      return text;
    }
  }
  throw Error('timeout '+s);
}
run('','VOTRE CHOIX');
for(let i=1;i<=6;i++){
  run(String(i)); assert.equal(machine.get('P'),i*3-2);
}
run('01');
for(let i=1;i<=18;i++){
  assert.equal(machine.get('P'),i);
  const title=run().split('L > ')[1].split('\n')[0].trim();
  run('L',title); run('B');assert.equal(machine.get('P'),i);run('D');
}
run('A','CHERCHE PLATINE');
run('08PHARE#','5 RESULTAT');
run('1','LE PHARE SE RALLUME');
run('B','5 RESULTAT');
run('RXYZ.','0 RESULTAT');
run('RA#','18 RESULTAT');
run('DD6','CHERCHE PLATINE');
run('07EHELLO*O#','MOI > HELLO');
run('EABC/','MOI > HELLO');
for(let i=0;i<7;i++)run('EPOST '+i+'.','MOI > POST '+i);
assert.ok(!run().includes('POST 0'));
run('0','VOTRE CHOIX');
console.log('PASS: 18 pages, every link, history, search, pagination, corrections, message limit');
