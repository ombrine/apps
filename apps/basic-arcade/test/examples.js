// Run with the same files as test/classic.js and files/examples.js.
(function () {
  let passed = 0;
  function check(ok, why) {
    if (!ok) throw Error(why);
  }
  for (const id of Object.keys(Targets)) {
    check(Examples[id].length >= 2, id);
    for (const [title, _, code] of Examples[id]) {
      const project = Cartridge.decode(Cartridge.encode(code, Cartridge.sprites(), id));
      check(project.target === id && project.code === code, title + ' round trip');
      const engine = id === 'arcade' ? Basic : Classic;
      const p = engine.compile(project.code, id);
      const output = [],
        ops = [],
        keys = ['D', ' ', 'S', 'Q'];
      const vm = engine.machine(
        {
          print: (s) => output.push(s),
          key: () => keys.shift() || '',
          draw: (op, args) => ops.push([op, ...args]),
          btn: (i) => i === 3,
        },
        id,
      );
      let st,
        ticks = 0;
      do {
        st = vm.exec(p, 'MAIN', id === 'arcade' ? 18000 : 113, st);
        if (st.input)
          vm.input(st.input, st.input === 'G' ? String(vm.get('N')) : 'ABCD', st.indexes);
        check(++ticks < 1000, title + ' timeout');
      } while (!st.done);
      if (p.game) {
        vm.exec(p, 'UPDATE', 1600);
        vm.exec(p, 'DRAW', 1600);
      }
      const count = (op) => ops.filter((a) => a[0] === op).length;
      switch (title) {
        case 'Sky ferry':
          check(vm.get('X') === 55 && count('RECT') >= 6, title);
          break;
        case 'Pixel quilt':
          check(count('RECT') === 512, title);
          break;
        case 'Moon ridge':
          check(count('SET') > 100 && count('RESET') > 100, title);
          break;
        case 'Number hunt':
          check(output.pop().includes('IN 1 TRIES'), title);
          break;
        case 'Rose plotter':
          check(count('LINE') === 3240, title);
          break;
        case 'Lava tiles':
          check(count('PLOT') === 1600, title);
          break;
        case 'Prism spiral':
          check(count('DRAW') === 120, title);
          break;
        case 'Mirror type':
          check(output.pop() === 'DCBA', title);
          break;
        case 'Winter tree':
          check(count('DRAW') === 255, title);
          break;
        case 'Prime sieve':
          check(
            output.slice(1).join(' ') ===
              '2 3 5 7 11 13 17 19 23 29 31 37 41 43 47 53 59 61 67 71 73 79 83 89 97',
            title,
          );
          break;
        case 'Wave loom':
          check(count('POKE') === 962, title);
          break;
        case 'Night sketch':
          check(vm.get('X') === 21 && vm.get('Y') === 13 && vm.get('C') === 4, title);
          break;
        default:
          throw Error('Missing checks for ' + title);
      }
      passed++;
    }
  }
  print(passed + ' demo checks passed');
})();
