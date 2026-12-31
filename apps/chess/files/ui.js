// Written by Codex (AI coding agent) for Ombrine. Apache-2.0.
(() => {
  const $ = (id) => document.getElementById(id),
    canvas = $("board");
  const side = (c) => S.sides[c === 1 ? 0 : 1],
    name = (i) => Game.square(i, data.size);
  const defaults = { mode: 0, level: 2, human: 1, size: 8, moves: [] };
  let state,
    data,
    keys,
    labels,
    end,
    thinking,
    paused = false,
    selected = -1,
    cursor = 0,
    highlight = false,
    flipped = false,
    locked = false;
  let legal = [],
    pending = [];
  function replay(d, append) {
    if (
      !d ||
      !Number.isInteger(d.level) || d.level < 0 || d.level >= S.levels.length ||
      ![0, 1].includes(d.mode) ||
      ![1, -1].includes(d.human) ||
      ![8].includes(d.size) ||
      !Array.isArray(d.moves) ||
      d.moves.length > 1024
    )
      throw Error();
    let s = Game.initial(d.size),
      history = [Game.key(s)],
      log = [],
      finish = "",
      list = [];
    if (append) {
      s = state;
      history = keys.slice();
      log = labels.slice();
      list = legal;
    }

    function inspect() {
      list = Game.moves(s);
      finish = Game.result(s, list, history);
    }
    if (!append) inspect();
    for (const move of append ? d.moves.slice(-1) : d.moves) {
      if (finish) throw Error();

      const m = list.find((x) => same(x, move));
      if (!m) throw Error();
      log.push(Game.label(s, m));
      s = Game.play(s, m);

      history.push(Game.key(s));

      inspect();
    }
    return { s, history, log, finish, list };
  }
  function adopt(d, r) {
    if (!d.moves.length || !data) flipped = !d.mode && d.human < 0;
    data = d;
    state = r.s;
    keys = r.history;
    labels = r.log;
    end = r.finish;
    legal = r.list;
    if (data.moves.length >= 1024 && !end) end = "limit";
    selected = -1;
    pending = [];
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
    const task = (thinking = { search: Game.bot(state, data.level) });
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
      size: 8,
      moves: [],
    });
  }).className = "primary";
  $("new").onclick = () => {
    stop();
    mode.selectedIndex = data.mode;
    level.selectedIndex = data.level;
    color.selectedIndex = data.human === 1 ? 0 : 1;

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

  function same(a, b) {
    return a.from === b.from && a.to === b.to && a.promote === b.promote;
  }
  $("extra").textContent = S.flip;
  $("extra").onclick = () => {
    flipped = !flipped;
    paint();
  };

  function render() {
    let status = thinking ? S.thinking : side(state.turn) + S.turn;
    $("match").textContent =
      S.mode[data.mode] + (data.mode ? "" : " · " + S.levels[data.level] + " · " + side(data.human));

    if (end)
      status =
        end === "mate" ? S.mate + " · " + side(-state.turn) + S.won : S[end];
    else if (Game.check(state)) status += " · " + S.check;
    const panel = $("promotion");
    panel.hidden = !pending.length;
    panel.textContent = "";
    if (pending.length) {
      panel.textContent = S.promotion;
      panel.appendChild(document.createElement("br"));
      for (const m of pending)
        button(panel, S.pieces[m.promote], () => move(m));
      button(panel, S.cancel, () => {
        pending = [];
        render();
      });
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
    draw(
      canvas,
      state,
      flipped,
      last,
      highlight ? cursor : -1,
      selected,
      legal,
    );
    const p = state.b[cursor];
    canvas.setAttribute(
      "aria-label",
      S.title +
        " · " +
        name(cursor) +
        " · " +
        (p ? side(Math.sign(p)) + " " + S.pieces[Math.abs(p)] : S.empty),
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

    if (pending.length) return;
    const options = legal.filter((m) => m.from === selected && m.to === i);
    if (options.length === 1) return move(options[0]);
    if (options.length) {
      pending = options;
      render();
      $("promotion").querySelector("button").focus();
      return;
    }
    selected = selected !== i && state.b[i] * state.turn > 0 ? i : -1;
    paint();
  }
  const map = (i) => (flipped ? state.b.length - 1 - i : i);
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect(),
      n = data.size;
    const index = (v, len) => Math.floor((((v / len) * 1000 - 40) * n) / 920);
    const x = index(e.clientX - r.left, r.width),
      y = index(e.clientY - r.top, r.height);
    if (x < 0 || x >= n || y < 0 || y >= n) return;
    highlight = false;
    cursor = map(y * n + x);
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
    let i = map(cursor),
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
      case "Escape":
        selected = -1;
        pending = [];
        render();
        break;
      default:
        return;
    }
    e.preventDefault();
    cursor = map(i);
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
