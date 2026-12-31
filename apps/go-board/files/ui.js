// Written by Codex (AI coding agent) for Ombrine. Apache-2.0.
(() => {
  const $ = (id) => document.getElementById(id),
    canvas = $("board");
  const side = (c) => S.sides[c === 1 ? 0 : 1],
    name = (i) => Game.square(i, data.size);
  const defaults = { mode: 0, level: 2, human: 1, size: 9, moves: [] };
  let state,
    data,
    keys,
    labels,
    end,
    thinking,
    paused = false,
    cursor = 0,
    highlight = false,
    locked = false;

  function replay(d, append) {
    if (
      !d ||
      !Number.isInteger(d.level) || d.level < 0 || d.level >= S.levels.length ||
      ![0, 1].includes(d.mode) ||
      ![1, -1].includes(d.human) ||
      ![9, 13].includes(d.size) ||
      !Array.isArray(d.moves) ||
      d.moves.length > 1024
    )
      throw Error();
    let s = Game.initial(d.size),
      history = [Game.key(s)],
      log = [],
      finish = "";
    if (append) {
      s = state;
      history = keys.slice();
      log = labels.slice();
    }

    const seen = new Set(history);

    function inspect() {
      if (s.passes === 2) finish = "score";
    }
    if (!append) inspect();
    for (const move of append ? d.moves.slice(-1) : d.moves) {
      if (finish) throw Error();

      if (!Number.isInteger(move)) throw Error();
      log.push(move === -1 ? S.passMove : Game.square(move, d.size));
      s = Game.play(s, move, seen);
      if (!s) throw Error();

      history.push(Game.key(s));

      seen.add(history[history.length - 1]);

      inspect();
    }
    return { s, history, log, finish };
  }
  function adopt(d, r) {
    data = d;
    state = r.s;
    keys = r.history;
    labels = r.log;
    end = r.finish;
    if (data.moves.length >= 1024 && !end) end = "limit";
    cursor = Math.min(cursor, state.b.length - 1);
  }
  function stop() {
    if (thinking) clearTimeout(thinking.timer);
    thinking = null;
  }
  function change(d, append = false) {
    if (locked && d.moves.length) return;
    let r;
    try {
      r = replay(d, append);
    } catch {
      $("note").textContent = S.invalid;
      return;
    }
    try {
      localStorage.setItem("match.v1", JSON.stringify(d));
    } catch {
      render();
      $("note").textContent = S.error;
      return;
    }
    stop();
    locked = false;
    paused = false;
    adopt(d, r);
    $("note").textContent = "";
    $("setup").hidden = true;
    $("play").hidden = false;

    render();
    think();
  }
  function move(m) {
    if (end) return;
    change({ ...data, moves: data.moves.concat([m]) }, true);
  }
  function think() {
    if (
      end ||
      data.mode ||
      data.human === state.turn ||
      paused ||
      locked ||
      thinking ||
      !$("setup").hidden
    )
      return;
    const task = (thinking = { search: Game.bot(state, data.level, keys) });
    function step() {
      if (thinking !== task) return;
      try {
        const reply = task.search.next();
        if (!reply.done) {
          task.timer = setTimeout(step, 0);
          return;
        }
        stop();
        move(reply.value);
      } catch {
        stop();
        paused = true;
        render();
        $("note").textContent = S.fallback;
      }
    }
    render();
    task.timer = setTimeout(step, 0);
  }
  function button(parent, text, fn) {
    const b = document.createElement("button");
    b.textContent = text;
    b.onclick = fn;
    parent.appendChild(b);
    return b;
  }
  function control(title, values, index) {
    const label = document.createElement("label");
    label.textContent = title;
    const select = document.createElement("select");
    for (const v of values) {
      const opt = document.createElement("option");
      opt.textContent = v;
      select.appendChild(opt);
    }
    label.appendChild(select);
    $("setup").appendChild(label);
    select.selectedIndex = index;
    return select;
  }
  const mode = control(S.opponent, S.mode, 0),
    color = control(S.color, S.sides, 0);

  const size = control(S.size, ["9 × 9", "13 × 13"], 0);

  const level = control(S.difficulty, S.levels, defaults.level);
  mode.onchange = () => {
    color.parentNode.hidden = level.parentNode.hidden = mode.selectedIndex === 1;
  };
  button($("setup"), S.cancel, () => {
    $("setup").hidden = true;
    $("play").hidden = false;
    render();
    think();
  });
  button($("setup"), S.start, () => {
    change({
      mode: mode.selectedIndex,
      level: level.selectedIndex,
      human: color.selectedIndex ? -1 : 1,
      size: size.selectedIndex ? 13 : 9,
      moves: [],
    });
  }).className = "primary";
  $("new").onclick = () => {
    stop();
    mode.selectedIndex = data.mode;
    level.selectedIndex = data.level;
    color.selectedIndex = data.human === 1 ? 0 : 1;

    size.selectedIndex = data.size === 9 ? 0 : 1;

    mode.onchange();
    $("play").hidden = true;
    $("setup").hidden = false;
    render();
    mode.focus();
  };
  $("undo").onclick = () => {
    const count = !data.mode && !paused && state.turn === data.human ? 2 : 1;
    change({ ...data, moves: data.moves.slice(0, -count) });
  };
  $("new").textContent = S.newGame;
  $("undo").textContent = S.undo;
  $("help").textContent = S.help;
  $("hint").textContent = S.hint;

  $("extra").textContent = S.passMove;
  $("extra").onclick = () => move(-1);

  function render() {
    let status = thinking ? S.thinking : side(state.turn) + S.turn;
    $("match").textContent =
      S.mode[data.mode] + (data.mode ? "" : " · " + S.levels[data.level] + " · " + side(data.human));

    $("extra").disabled = !!(
      thinking ||
      end ||
      locked ||
      (!paused && !data.mode && state.turn !== data.human)
    );

    $("score").textContent =
      S.rules + "\n" + S.captures + " " + state.taken.join(" / ");
    if (end === "score") {
      const score = Game.score(state);
      status = side(Game.winner(state)) + S.won;
      $("score").textContent =
        S.points +
        " · " +
        side(1) +
        " " +
        score[0] +
        " / " +
        side(-1) +
        " " +
        score[1];
    }

    if (end === "limit") status = S.limit;
    $("status").textContent = status;
    $("undo").disabled =
      locked ||
      !labels.length ||
      (!data.mode && !paused && labels.length === 1 && data.human < 0);
    $("caption").textContent = S.moves + " · " + labels.length;
    const log = $("history");
    log.textContent = labels.length ? "" : S.first;
    for (let i = 2 * Math.floor((labels.length - 1) / 2); i >= 0; i -= 2) {
      const row = document.createElement("div");
      for (const text of [i / 2 + 1, labels[i], labels[i + 1] || ""]) {
        const el = document.createElement(row.childNodes.length ? "span" : "b");
        el.textContent = text;
        row.appendChild(el);
      }
      log.appendChild(row);
    }
    log.scrollTop = 0;
    paint();
  }
  function paint() {
    const last = data.moves[data.moves.length - 1];
    draw(canvas, state, last, highlight ? cursor : -1);
    const p = state.b[cursor];
    canvas.setAttribute(
      "aria-label",
      S.title +
        " · " +
        name(cursor) +
        " · " +
        (p ? side(Math.sign(p)) : S.empty),
    );
  }
  function choose(i) {
    if (
      thinking ||
      locked ||
      end ||
      !$("setup").hidden ||
      (!paused && !data.mode && state.turn !== data.human)
    )
      return;
    $("note").textContent = "";

    if (!Game.play(state, i, new Set(keys))) {
      $("note").textContent = S.ko;
      return;
    }
    move(i);
  }

  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect(),
      n = data.size;
    const index = (v, len) => Math.floor((((v / len) * 1000 - 40) * n) / 920);
    const x = index(e.clientX - r.left, r.width),
      y = index(e.clientY - r.top, r.height);
    if (x < 0 || x >= n || y < 0 || y >= n) return;
    highlight = false;
    cursor = y * n + x;
    choose(cursor);
  };
  canvas.onfocus = () => {
    highlight = true;
    paint();
  };
  canvas.onblur = () => {
    highlight = false;
    paint();
  };
  canvas.onkeydown = (e) => {
    let i = cursor,
      n = data.size;
    switch (e.key) {
      case "ArrowRight":
        if (i % n < n - 1) i++;
        break;
      case "ArrowLeft":
        if (i % n) i--;
        break;
      case "ArrowDown":
        if (i + n < n * n) i += n;
        break;
      case "ArrowUp":
        if (i >= n) i -= n;
        break;
      case "Enter":
      case " ":
        choose(cursor);
        break;

      default:
        return;
    }
    e.preventDefault();
    cursor = i;
    highlight = true;
    paint();
  };
  try {
    const raw = localStorage.getItem("match.v1");
    if (raw && raw.length > 65536) throw Error();
    const d = raw ? JSON.parse(raw) : defaults;
    if (d.level === undefined) d.level = defaults.level;
    adopt(d, replay(d));
  } catch {
    locked = true;
    adopt(defaults, replay(defaults));
    $("note").textContent = S.loadError;
  }

  render();
  think();
})();
