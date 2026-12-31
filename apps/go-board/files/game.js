// Written by Codex (AI coding agent) for Ombrine. Apache-2.0.
const Game = (() => {
  const near = {};
  function initial(n = 9) {
    if (n !== 9 && n !== 13) throw Error();
    if (!near[n])
      near[n] = Array.from({ length: n * n }, (_, i) =>
        [i - n, i + n, i % n ? i - 1 : -1, i % n < n - 1 ? i + 1 : -1].filter(
          (j) => j >= 0 && j < n * n,
        ),
      );
    return { n, b: Array(n * n).fill(0), turn: 1, passes: 0, taken: [0, 0] };
  }
  const square = (i, n) => "ABCDEFGHJKLMNOP"[i % n] + (n - Math.floor(i / n));
  const key = (s) => s.b.map((x) => x + 1).join("");
  function group(b, i, n) {
    const stones = [i],
      seen = new Set(stones),
      lib = new Set(),
      border = new Set();
    for (let k = 0; k < stones.length; k++)
      for (const j of near[n][stones[k]]) {
        if (b[j] === b[i]) {
          if (!seen.has(j)) {
            seen.add(j);
            stones.push(j);
          }
        } else if (!b[j]) lib.add(j);
        else border.add(b[j]);
      }
    return { stones, lib, border };
  }
  function play(s, to, keys) {
    const { turn: c, n } = s;
    if (to === -1) return { ...s, turn: -c, passes: s.passes + 1 };
    if (s.b[to] !== 0) return null;
    const b = s.b.slice(),
      taken = s.taken.slice();
    b[to] = c;
    for (const j of near[n][to])
      if (b[j] === -c) {
        const chain = group(b, j, n);
        if (!chain.lib.size)
          for (const p of chain.stones) {
            b[p] = 0;
            taken[c === 1 ? 0 : 1]++;
          }
      }
    if (!near[n][to].some((j) => !b[j]) && !group(b, to, n).lib.size)
      return null;
    const next = { b, n, turn: -c, passes: 0, taken };
    if (keys && keys.has(key(next))) return null;
    return next;
  }
  // Chinese area scoring. Play disputed groups out before both players pass.
  function score(s) {
    const seen = new Set(),
      points = [0, 6.5];
    s.b.forEach((v, i) => {
      if (seen.has(i)) return;
      if (v) points[v === 1 ? 0 : 1]++;
      else {
        const { stones, border } = group(s.b, i, s.n);
        stones.forEach((j) => seen.add(j));
        if (border.size === 1) points[border.has(1) ? 0 : 1] += stones.length;
      }
    });
    return points;
  }
  function winner(s) {
    const [b, w] = score(s);
    return b > w ? 1 : -1;
  }
  function eye(s, i) {
    return near[s.n][i].every((j) => s.b[j] === s.turn);
  }
  function candidates(s, keys) {
    const list = [];
    for (let i = 0; i < s.b.length; i++)
      if (!s.b[i] && !eye(s, i) && play(s, i, keys)) list.push(i);
    list.push(-1);
    return list;
  }
  // Each edge tracks direct wins and later moves played by the same side (RAVE).
  function branch(to) {
    return { to, count: 0, wins: 0, later: 0, good: 0, children: null };
  }
  function select(node) {
    let best = -Infinity,
      choice;
    for (const edge of node.children) {
      const n = edge.count,
        r = edge.later,
        beta = r / (r + n + (n * r) / 90 || 1);
      const v =
        ((1 - beta) * (edge.wins + 1)) / (n + 2) +
        (beta * edge.good) / (r || 1) +
        0.55 * Math.sqrt(Math.log(node.count + 2) / (n + 1)) +
        (edge.to < 0 ? -0.3 : Math.random() * 0.025);
      if (v > best) {
        best = v;
        choice = edge;
      }
    }
    return choice;
  }
  function randomMove(s, previous) {
    if (previous >= 0) {
      for (const i of [previous, ...near[s.n][previous]]) {
        if (!s.b[i]) continue;
        const { lib } = group(s.b, i, s.n);
        if (lib.size === 1) {
          const j = lib.values().next().value;
          const next = play(s, j);
          if (next) return [j, next];
        }
      }
    }
    const size = s.b.length,
      start = Math.floor(Math.random() * size);
    for (let k = 0; k < size; k++) {
      const i = (start + k) % size;
      if (s.b[i] || eye(s, i)) continue;
      const next = play(s, i);
      if (next) return [i, next];
    }
    return [-1, play(s, -1)];
  }
  function* bot(s, level, history) {
    const ms = [100, 350, 1500, 4000, 10000][level];
    const limit = [300, 3000][level] || 1000000;
    let slice = Date.now();
    const keys = new Set(history),
      deadline = Date.now() + ms,
      root = branch(-1);
    if (s.passes && winner(s) === s.turn) return -1;
    root.children = candidates(s, keys).map(branch);
    if (root.children.length === 1) return -1;
    do {
      let pos = s,
        node = root;
      const path = [root],
        line = [],
        seen = new Set(keys);
      while (pos.passes < 2) {
        if (!node.children) {
          if (node.count < 3) break;
          node.children = candidates(pos, seen).map(branch);
        }
        node = select(node);
        pos = play(pos, node.to, seen);
        seen.add(key(pos));
        path.push(node);
        line.push(node.to);
      }
      // Bound rollouts independently of repetition in the simulated games.
      while (pos.passes < 2 && line.length < s.b.length * 2) {
        const [to, next] = randomMove(pos, line[line.length - 1]);
        line.push(to);
        pos = next;
        if (line.length % 8 === 0) {
          if (Date.now() - slice >= 12) {
            yield;
            slice = Date.now();
          }
          if (Date.now() >= deadline) break;
        }
      }
      const win = winner(pos);
      for (let i = 0; i < path.length; i++) {
        const current = path[i],
          turn = i % 2 ? -s.turn : s.turn;
        current.count++;
        if (win === -turn) current.wins++;
        if (!current.children) continue;
        const later = new Set();
        for (let j = i; j < line.length; j += 2) later.add(line[j]);
        for (const child of current.children)
          if (later.has(child.to)) {
            child.later++;
            if (win === turn) child.good++;
          }
      }
      if (Date.now() - slice >= 12) {
        yield;
        slice = Date.now();
      }
    } while (Date.now() < deadline && root.count < limit);
    return root.children.sort((a, b) => b.count - a.count || b.good - a.good)[0]
      .to;
  }
  return { initial, square, key, group, play, score, winner, bot };
})();
if (typeof module !== "undefined") module.exports = Game;
