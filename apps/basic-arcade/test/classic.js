(function () {
  let count = 0;
  function check(v, label) {
    if (!v) throw Error(label);
    count++;
  }
  function reject(fn, message) {
    try {
      fn();
    } catch (e) {
      check(e.message.includes(message), e.message);
      return;
    }
    throw Error('Missing error ' + message);
  }
  function run(id, source, answers = []) {
    const out = [],
      draw = [],
      writes = [],
      vm = Classic.machine(
        {
          print: (s) => out.push(s),
          write: (...args) => writes.push(args),
          key: () => 'Z',
          draw: (op, a) => draw.push([op, a]),
          point: () => -1,
          peek: () => 65,
        },
        id,
      );
    const p = Classic.compile(source, id);
    let st,
      steps = 0;
    do {
      st = vm.exec(p, 'MAIN', 3, st);
      if (st.input) vm.input(st.input, answers.shift(), st.indexes);
      if (++steps > 5000) throw Error('Did not finish');
    } while (!st.done);
    return { out: out.join('|'), draw, writes, vm, steps };
  }
  const trs = 'trs80-level2';
  for (const id of Object.keys(Targets)) {
    const d = Targets[id],
      source = id === 'arcade' ? Cartridge.examples.hello : d.code;
    const decoded = Cartridge.decode(Cartridge.encode(source, Cartridge.sprites(), id));
    check(decoded.target === id && decoded.code === source, 'round trip ' + id);
    if (id === 'arcade') continue;
    check(run(id, source).draw.length > 0, 'graphics ' + id);
    const jump = id === 'spectrum' ? 'GO SUB' : 'GOSUB';
    const src = '10 FOR I=1 TO 3\n20 ' + jump + ' 60\n30 NEXT I\n40 END\n60 PRINT I*I\n70 RETURN';
    check(run(id, src).out === '1|4|9', 'subroutine ' + id);
    check(
      run(
        id,
        '10 DATA 8,9,"A:B"\n20 DIM A(3)\n30 READ A(1),A(2),N$\n40 RESTORE\n50 READ A(3)\n60 PRINT A(1)+A(2)+A(3);N$',
      ).out === '25A:B',
      'data ' + id,
    );
    check(
      run(id, '10 DIM A(3)\n20 FOR I=1 TO 2\n30 INPUT A(I)\n40 NEXT I\n50 PRINT A(1)+A(2)', [
        '4',
        '6',
      ]).out === '10',
      'input ' + id,
    );
    reject(() => run(id, '10 RETURN'), 'Unmatched');
    reject(() => run(id, '10 ' + jump + ' 10'), 'stack full');
  }
  check(run(trs, '10FORI=1TO3:PRINTI;:NEXTI:PRINT "OK"').out === '123OK', 'compact');
  check(
    run(
      trs,
      '10 IF 0 THEN PRINT 9:PRINT 8 ELSE PRINT 2:PRINT 3\n20 IF 1 THEN 40 ELSE 30\n30 PRINT 0\n40 PRINT 4',
    ).out === '2|3|4',
    'ELSE',
  );
  check(
    run(
      trs,
      '10 ON 2 GOSUB 40,50\n20 END\n40 PRINT 0:RETURN\n50 PRINT MID$("ABC",2,1);RIGHT$("XYZ",2):RETURN',
    ).out === 'BYZ',
    'ON',
  );
  check(run(trs, 'SET(1,2):PRINT POINT(1,2);INKEY$;RND(1)').out === '-1Z1', 'TRS-80 I/O');
  check(run(trs, 'PRINT 1=1').out === '-1', 'true');
  check(run('spectrum', 'LET a$="SPECS": PRINT a$(2 TO 4);a$(5)').out === 'PECS', 'slice');
  check(run('spectrum', 'PRINT 1=1').out === '1', 'true spectrum');
  reject(() => run('spectrum', '10 X=7'), 'LET');
  reject(() => run('spectrum', 'DIM A(2): LET A(0)=1'), 'bounds');
  check(run('spectrum', 'LET X=RND: PRINT X>=0 AND X<1').out === '1', 'RND');
  check(
    run(
      'bbc',
      '10 X=7: PROCtest(2): PRINT X: END\n20 DEF PROCtest(X)\n30 LOCAL Y\n40 REPEAT:Y=Y+1:UNTIL Y=3\n50 PRINT X^Y:ENDPROC',
    ).out === '8|7',
    'BBC procedure',
  );
  check(run('bbc', 'PRINT FNcube(3): END\nDEF FNcube(X)=X^3').out === '27', 'function');
  check(run('applesoft', '10 HGR: HCOLOR=3: HPLOT 1,1 TO 2,3 TO 4,5').draw.length === 5, 'HPLOT');
  check(run('c64', '10 GET K$:PRINT K$;PEEK(1024)').out === 'Z65', 'GET');
  check(run('c64', 'DEF FN A(X)=X*2:PRINT FN A(5)').out === '10', 'DEF FN');
  for (const id of [trs, 'applesoft', 'c64']) {
    const spaces = id === 'applesoft' ? 4 : 5;
    check(run(id, 'PRINT TAB(5);"X"').out === ' '.repeat(spaces) + 'X', id + ' TAB');
    check(
      run(id, 'PRINT "AB";:PRINT TAB(20);"X"').out === 'AB' + ' '.repeat(spaces + 13) + 'X',
      id + ' TAB across statements',
    );
    check(run(id, 'PRINT "AB";TAB(1);"C"').out === 'ABC', id + ' TAB behind cursor');
    reject(() => run(id, 'PRINT TAB(-1)'), 'Invalid TAB');
  }
  check(run(trs, 'PRINT TAB(65);"X"').out === ' X', 'TRS TAB wraps');
  check(run('applesoft', 'PRINT TAB(41);"X"').out === ' '.repeat(40) + 'X', 'Apple TAB wraps');
  check(run('c64', 'FOR I=5 TO 1:PRINT I:NEXT I').out === '5', 'C64 positive step');
  check(run('c64', 'FOR I=1 TO 5 STEP -1:PRINT I:NEXT I').out === '1', 'C64 negative step');
  check(run('spectrum', 'FOR I=5 TO 1:PRINT I:NEXT I').out === '', 'Spectrum empty loop');
  check(run('spectrum', 'LET A$="YES" AND 0:PRINT "[";A$;"]"').out === '[]', 'false string AND');
  check(run('spectrum', 'PRINT "YES" AND 1').out === 'YES', 'true string AND');
  check(run('spectrum', 'PRINT 5 AND 3;5 OR 0;5 AND 0').out === '550', 'numeric logic');
  const at = run('spectrum', 'PRINT AT 5,3;"HI";AT 6,0;"YO"');
  check(
    JSON.stringify(at.writes) === '[["HI",false,[5,3]],["YO",true,[6,0]]]',
    'multiple AT positions and newline',
  );
  check(at.out === 'HIYO', 'AT console output');
  check(Classic.numberedLine('10PRINT 123')[2] === 'PRINT 123', 'compact listing edit');
  check(Classic.numberedLine(' 20 ')[2] === '', 'bare line number');
  check(!Classic.numberedLine('PRINT 1'), 'unnumbered statement');
  const loop = Classic.compile('10 GOTO 10', trs);
  check(!Classic.machine({}, trs).exec(loop, 'MAIN', 100).done, 'cooperative loop');
  reject(
    () =>
      Cartridge.decode('{"format":"basic-arcade","version":2,"code":"PRINT 1","target":"unknown"}'),
    'Unknown',
  );
  check(
    Cartridge.decode('{"format":"basic-arcade","version":2,"code":"PRINT 1","target":"bbc"}')
      .target === 'bbc',
    'minimal',
  );
  print(count + ' target checks passed');
})();
