// Written by Codex (AI coding agent) for Ombrine. Apache-2.0.
const test = require("node:test"),
  assert = require("node:assert/strict"),
  G = require("./files/game");
function count(s, d) {
  return d ? G.moves(s).reduce((a, m) => a + count(G.play(s, m), d - 1), 0) : 1;
}
function line(...moves) {
  let s = G.initial();
  for (const move of moves) {
    const m = G.moves(s).find(
      (x) => G.square(x.from) + G.square(x.to) === move,
    );
    assert.ok(m, move);
    s = G.play(s, m);
  }
  return s;
}
function position(pieces) {
  const s = G.initial();
  s.b.fill(0);
  s.rights = 0;
  for (const [sq, p] of Object.entries(pieces))
    s.b[s.b.findIndex((_, i) => G.square(i) === sq)] = p;
  return s;
}
test("opening perft", () => assert.equal(count(G.initial(), 4), 197281));
test("castle moves both pieces and retires rights", () => {
  const s = line("e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "e1g1");
  assert.deepEqual(s.b.slice(60), [0, 4, 6, 0]);
  assert.equal(s.rights, 12);
});
test("no castling through check", () => {
  const s = position({ e1: 6, h1: 4, e8: -6, f8: -4 });
  s.rights = 1;
  assert.ok(!G.moves(s).some((m) => m.from === 60 && m.to === 62));
});
test("en passant removes the bypassed pawn", () => {
  const s = line("e2e4", "a7a6", "e4e5", "d7d5", "e5d6");
  assert.equal(s.b[27], 0);
  assert.equal(s.b[19], 1);
});
test("en passant cannot expose the king", () => {
  const s = position({ a5: 6, b5: 1, c5: -1, h5: -4, a8: -6 });
  s.ep = 18;
  assert.ok(!G.moves(s).some((m) => m.to === 18));
});
test("promotion choices", () => {
  const s = position({ a1: 6, h8: -6, a7: 1 });
  assert.deepEqual(
    G.moves(s)
      .filter((m) => m.from === 8)
      .map((m) => G.play(s, m).b[0]),
    [5, 4, 3, 2],
  );
});
test("mate and stalemate", () => {
  const s = line("f2f3", "e7e5", "g2g4", "d8h4");
  assert.equal(G.result(s, G.moves(s), []), "mate");
  const t = position({ a1: 6, c2: -6, b3: -5 });
  assert.equal(G.result(t, G.moves(t), []), "stale");
});
test("draws and repetition identity", () => {
  const s = line("e2e4");
  const k = G.key(s);
  assert.equal(G.key({ ...s, ep: -1 }), k);
  assert.notEqual(G.key({ ...s, rights: 0 }), k);
  assert.equal(G.result(s, G.moves(s), [k, k, k]), "repeat");
  assert.equal(G.result({ ...s, quiet: 100 }, G.moves(s), []), "fifty");
  const t = position({ a1: 6, b1: 3, h8: -6 });
  assert.equal(G.result(t, G.moves(t), []), "material");
});
test("computer replies legally after e2-e4 without changing the position", () => {
  const s = line("e2e4");
  const search = G.bot(s, 2);
  let reply = search.next();
  while (!reply.done) reply = search.next();
  assert.ok(G.moves(s).some((m) => G.label(s, m) === G.label(s, reply.value)));
  assert.deepEqual(s, line("e2e4"));
});
