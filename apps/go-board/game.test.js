// Written by Codex (AI coding agent) for Ombrine. Apache-2.0.
const test = require("node:test"),
  assert = require("node:assert/strict"),
  G = require("./files/game");
function board(black, white) {
  const s = G.initial();
  black.forEach((i) => (s.b[i] = 1));
  white.forEach((i) => (s.b[i] = -1));
  return s;
}
test("multi-stone capture, immutable position", () => {
  const s = board([2, 9], [0, 1]),
    t = G.play(s, 10);
  assert.deepEqual(t.b.slice(0, 2), [0, 0]);
  assert.deepEqual(t.taken, [2, 0]);
  assert.equal(s.b[0], -1);
});
test("suicide and occupied points", () => {
  const s = board([], [1, 9]);
  assert.equal(G.play(s, 0), null);
  assert.equal(G.play(s, 1), null);
});
test("positional superko with later intervening positions", () => {
  const s = board([1, 9, 19], [10, 2, 12, 20]);
  const t = G.play(s, 11);
  assert.equal(G.key(G.play(t, 10)), G.key(s));
  assert.equal(G.play(t, 10, new Set([G.key(s), G.key(t), "other"])), null);
});
test("passes reset on placement, pass allowed despite superko", () => {
  const s = G.initial(),
    t = G.play(s, -1, new Set([G.key(s)]));
  assert.equal(G.play(t, -1).passes, 2);
  assert.equal(G.play(t, 1).passes, 0);
});
test("area, neutral points and komi", () => {
  assert.deepEqual(G.score(G.initial()), [0, 6.5]);
  assert.deepEqual(G.score(board([1, 9], [80])), [3, 7.5]);
  assert.deepEqual(G.score(board([0], [])), [81, 6.5]);
});
test("both sizes and coordinate labels", () => {
  for (const n of [9, 13]) {
    const s = G.initial(n),
      i = finish(G.bot(s, 0, [G.key(s)]));
    assert.ok(i >= 0 && G.play(s, i));
    assert.deepEqual(s, G.initial(n));
    assert.equal(G.square(8, n), "J" + n);
  }
});
test("bot accepts a winning pass", () => {
  const s = G.play(board([0], [80]), -1);
  assert.equal(finish(G.bot(s, 2, [])), -1);
});

function finish(search) {
  let reply = search.next();
  while (!reply.done) reply = search.next();
  return reply.value;
}
