// Written by Codex (AI coding agent) for Ombrine. Apache-2.0.
const Game = (() => {
  const files = "abcdefgh",
    back = [4, 2, 3, 5, 6, 3, 2, 4];
  const square = (i) => files[i % 8] + (8 - (i >> 3));
  const rays = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  const jumps = [
    [1, 2],
    [-1, 2],
    [1, -2],
    [-1, -2],
    [2, 1],
    [-2, 1],
    [2, -1],
    [-2, -1],
  ];
  function initial() {
    return {
      b: [
        ...back.map((x) => -x),
        ...Array(8).fill(-1),
        ...Array(32).fill(0),
        ...Array(8).fill(1),
        ...back,
      ],
      turn: 1,
      rights: 15,
      ep: -1,
      quiet: 0,
    };
  }
  function step(i, [dx, dy]) {
    const x = (i % 8) + dx,
      y = (i >> 3) + dy;
    return x < 0 || x > 7 || y < 0 || y > 7 ? -1 : y * 8 + x;
  }
  function attacked(b, i, c) {
    for (const d of jumps) if (b[step(i, d)] === 2 * c) return true;
    for (let k = 0; k < 8; k++) {
      const d = rays[k];
      for (let j = step(i, d), n = 1; j >= 0; j = step(j, d), n++) {
        if (!b[j]) continue;
        const p = b[j] * c;
        if (
          p === 5 ||
          p === (k < 4 ? 4 : 3) ||
          (n === 1 && (p === 6 || (p === 1 && k >= 4 && d[1] === c)))
        )
          return true;
        break;
      }
    }
    return false;
  }
  function check(s) {
    return attacked(s.b, s.b.indexOf(6 * s.turn), -s.turn);
  }
  const rookRights = { 0: 8, 7: 4, 56: 2, 63: 1 };
  function play(s, m) {
    const { from: f, to: t, promote } = m,
      b = s.b.slice(),
      c = s.turn,
      p = b[f] * c;
    let rights = s.rights & ~rookRights[f] & ~rookRights[t];
    const quiet = p === 1 || b[t] ? 0 : s.quiet + 1;
    if (p === 1 && t === s.ep) b[t + 8 * c] = 0;
    if (p === 6) {
      rights &= c === 1 ? 12 : 3;
      if (Math.abs(t - f) === 2) {
        b[t > f ? f + 3 : f - 4] = 0;
        b[(t + f) / 2] = 4 * c;
      }
    }
    b[t] = promote ? promote * c : b[f];
    b[f] = 0;
    return {
      b,
      turn: -c,
      rights,
      quiet,
      ep: p === 1 && Math.abs(t - f) === 16 ? (t + f) / 2 : -1,
    };
  }
  function moves(s) {
    const { b, turn: c } = s,
      out = [],
      king = b.indexOf(6 * c);
    for (let f = 0; f < 64; f++) {
      const p = b[f] * c;
      if (p <= 0) continue;
      function add(to, promote = 0) {
        const m = { from: f, to, promote };
        if (!attacked(play(s, m).b, p === 6 ? to : king, -c)) out.push(m);
      }
      if (p === 1) {
        for (let x = -1; x <= 1; x++) {
          const t = step(f, [x, -c]);
          if (t < 0 || (x === 0 ? b[t] !== 0 : b[t] * c >= 0 && t !== s.ep))
            continue;
          if (t < 8 || t >= 56) for (const q of [5, 4, 3, 2]) add(t, q);
          else add(t);
          if (!x && f >> 3 === (c === 1 ? 6 : 1) && !b[t - 8 * c])
            add(t - 8 * c);
        }
        continue;
      }
      const dirs = p === 2 ? jumps : rays;
      for (let k = 0; k < 8; k++) {
        if ((p === 3 && k < 4) || (p === 4 && k >= 4)) continue;
        for (
          let j = step(f, dirs[k]);
          j >= 0 && b[j] * c <= 0;
          j = step(j, dirs[k])
        ) {
          add(j);
          if (b[j] || p === 2 || p === 6) break;
        }
      }
      if (p === 6 && s.rights && !check(s)) {
        for (const d of [1, -1]) {
          const bit = (c === 1 ? 1 : 4) * (d === 1 ? 1 : 2);
          if (
            s.rights & bit &&
            !b[f + d] &&
            !b[f + 2 * d] &&
            (d > 0 || !b[f - 3]) &&
            !attacked(b, f + d, -c)
          )
            add(f + 2 * d);
        }
      }
    }
    return out;
  }
  function key(s) {
    const ep =
      s.ep >= 0 &&
      moves(s).some((m) => m.to === s.ep && Math.abs(s.b[m.from]) === 1)
        ? s.ep
        : -1;
    return [s.b.join(","), s.turn, s.rights, ep].join("/");
  }
  function result(s, list, keys) {
    if (!list.length) return check(s) ? "mate" : "stale";
    if (s.quiet >= 100) return "fifty";
    if (keys.filter((k) => k === keys[keys.length - 1]).length >= 3)
      return "repeat";
    const pieces = s.b.map(Math.abs).filter((p) => p && p !== 6);
    if (!pieces.length || (pieces.length === 1 && pieces[0] <= 3))
      return "material";
    if (
      pieces.every((p) => p === 3) &&
      new Set(
        s.b
          .map((p, i) => (Math.abs(p) === 3 ? (i + (i >> 3)) % 2 : null))
          .filter((x) => x !== null),
      ).size === 1
    )
      return "material";
    return "";
  }
  function label(s, m) {
    if (Math.abs(s.b[m.from]) === 6 && Math.abs(m.from - m.to) === 2)
      return m.to > m.from ? "O-O" : "O-O-O";
    return (
      square(m.from) +
      (s.b[m.to] || (Math.abs(s.b[m.from]) === 1 && m.to === s.ep)
        ? "×"
        : "–") +
      square(m.to) +
      (m.promote ? "=" + " PNBRQK"[m.promote] : "")
    );
  }
  const value = [0, 100, 320, 330, 500, 900, 20000];
  function evaluate(s) {
    let score = 0;
    for (let i = 0; i < 64; i++) {
      const p = Math.abs(s.b[i]);
      if (!p) continue;
      const c = Math.sign(s.b[i]),
        rank = c > 0 ? 7 - (i >> 3) : i >> 3;
      const center = 7 - Math.abs((i % 8) - 3.5) - Math.abs(rank - 3.5);
      score +=
        c *
        (value[p] +
          (p === 1
            ? rank * 7 + center * 3
            : p === 6
              ? -center * 5
              : center * 6));
    }
    return s.turn * score;
  }
  // Iterative deepening keeps a complete choice when the time budget expires.
  function* bot(s, level) {
    const ms = [100, 200, 400, 800, 2000, 6000, 18000][level];
    const depthLimit = [1, 2, 4][level] || 64;
    const deadline = Date.now() + ms,
      stop = {},
      legal = moves(s);
    if (level < 2 && Math.random() < [0.3, 0.08][level])
      return legal[Math.floor(Math.random() * legal.length)];
    let best = legal[0],
      nodes = 0;
    let slice = Date.now();
    function* search(pos, depth, a, b, ply) {
      if (++nodes % 16 === 0) {
        if (Date.now() - slice >= 12) {
          yield;
          slice = Date.now();
        }
        if (Date.now() >= deadline) throw stop;
      }
      if (depth <= 0) {
        if (check(pos) && !moves(pos).length) return ply - 100000;
        return evaluate(pos);
      }
      const list = ply ? moves(pos) : legal;
      if (!list.length) return check(pos) ? ply - 100000 : 0;
      const priority = (m) =>
        !ply && m === best
          ? 50000
          : value[Math.abs(pos.b[m.to])] + value[m.promote];
      list.sort((x, y) => priority(y) - priority(x));
      let choice = list[0];
      for (const m of list) {
        const v = -(yield* search(play(pos, m), depth - 1, -b, -a, ply + 1));
        if (v > a) {
          a = v;
          choice = m;
        }
        if (a >= b) break;
      }
      if (!ply) best = choice;
      return a;
    }
    try {
      for (let d = 1; d <= depthLimit; d++) yield* search(s, d, -Infinity, Infinity, 0);
    } catch (e) {
      if (e !== stop) throw e;
    }
    return best;
  }
  return { initial, moves, play, key, result, bot, label, square, check };
})();
if (typeof module !== "undefined") module.exports = Game;
