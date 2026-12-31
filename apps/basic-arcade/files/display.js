// SPDX-License-Identifier: Apache-2.0
// Portable display and a small set of machine-specific I/O operations.
function VintageDisplay(canvas, id, readKey, tone) {
  const d = Targets[id],
    ctx = canvas.getContext('2d');
  const trs = id === 'trs80-level2',
    apple = id === 'applesoft',
    zx = id === 'spectrum',
    bbc = id === 'bbc',
    c64 = id === 'c64';
  const palette = c64
    ? [
        '#000000',
        '#ffffff',
        '#883932',
        '#67b6bd',
        '#8b3f96',
        '#55a049',
        '#40318d',
        '#bfce72',
        '#8b5429',
        '#574200',
        '#b86962',
        '#505050',
        '#787878',
        '#94e089',
        '#7869c4',
        '#9f9f9f',
      ]
    : zx
      ? [
          '#000',
          '#0000cc',
          '#cc0000',
          '#cc00cc',
          '#00cc00',
          '#00cccc',
          '#cccc00',
          '#ccc',
          '#000',
          '#00f',
          '#f00',
          '#f0f',
          '#0f0',
          '#0ff',
          '#ff0',
          '#fff',
        ]
      : apple
        ? [
            '#000',
            '#bb1650',
            '#332a99',
            '#db39eb',
            '#097e22',
            '#555',
            '#1685ff',
            '#65baff',
            '#805011',
            '#ff7511',
            '#aaa',
            '#ffa1b2',
            '#1ddd43',
            '#dddc32',
            '#65ffc3',
            '#fff',
          ]
        : ['#000', '#f33', '#3f5', '#ff4', '#46f', '#f4f', '#4ff', trs ? '#a7ffd0' : '#fff'];
  const memory = new Uint8Array(65536);
  let w = d.width,
    h = d.height,
    cols = d.cols,
    rows = d.rows,
    low = false,
    ink = c64 ? 14 : zx ? 0 : 7,
    paper = c64 ? 6 : zx ? 7 : 0,
    bright = 0,
    cx = 0,
    cy = 0,
    x = 0,
    y = 0;
  const color = (n) =>
    palette[(Math.abs(n | 0) + (zx && bright && n < 8 ? 8 : 0)) % palette.length];
  function wipe() {
    ctx.fillStyle = color(paper);
    ctx.fillRect(0, 0, w, h);
    cx = cy = 0;
    if (c64) {
      memory.fill(32, 1024, 2024);
      memory.fill(ink, 55296, 56296);
    }
  }
  function resize() {
    canvas.width = trs ? 512 : w;
    canvas.height = trs ? 192 : h;
    if (trs) ctx.scale(4, 4);
    if (bbc) {
      canvas.style.aspectRatio = '4 / 3';
      canvas.style.height = 'auto';
    }
    canvas.setAttribute('aria-label', d.name + ' ' + w + ' by ' + h);
    canvas.style.borderColor = color(c64 ? 14 : zx ? 7 : 0);
    wipe();
  }
  resize();
  if (c64) {
    memory[53280] = 14;
    memory[53281] = 6;
  }
  function cell(i, c, n) {
    const cw = w / cols,
      ch = h / rows,
      left = (i % cols) * cw,
      top = Math.floor(i / cols) * ch;
    ctx.fillStyle = color(paper);
    ctx.fillRect(left, top, cw, ch);
    ctx.fillStyle = color(n);
    if (c === '█') ctx.fillRect(left, top, cw, ch);
    else {
      ctx.font = (trs ? 10 : Math.floor(Math.min(ch, cw * 1.6))) + 'px monospace';
      ctx.textBaseline = 'top';
      if (trs) {
        ctx.save();
        ctx.scale(0.25, 0.25);
        ctx.font = '12px monospace';
        ctx.fillText(c, left * 4, top * 4);
        ctx.restore();
      } else ctx.fillText(c, left, top);
    }
  }
  function screen(i) {
    const c = memory[1024 + i];
    cell(i, c === 160 ? '█' : String.fromCharCode(c < 32 ? c + 64 : c), memory[55296 + i] & 15);
  }
  function poke(a, v) {
    if (a < 0 || a >= 65536 || v < 0 || v >= 256) throw Error('Illegal POKE');
    memory[a] = v;
    if (a === 53280) canvas.style.borderColor = color(v & 15);
    if (a === 53281 && paper !== (v & 15)) {
      paper = v & 15;
      for (let i = 0; i < 1000; i++) screen(i);
    }
    if (a >= 1024 && a < 2024) screen(a - 1024);
    if (a >= 55296 && a < 56296) screen(a - 55296);
  }
  function write(s, newline, pos) {
    if (pos) {
      const n = pos.length === 1 ? pos[0] : pos[0] * cols + pos[1];
      if (n < 0 || n >= cols * rows) throw Error('Invalid text position');
      cx = n % cols;
      cy = Math.floor(n / cols);
    }
    for (const c of s) {
      const code = c.charCodeAt(0);
      if (c64 && code === 147) {
        wipe();
        continue;
      }
      if (c64 && code === 19) {
        cx = cy = 0;
        continue;
      }
      if (code === 13) {
        cx = 0;
        cy++;
        continue;
      }
      if (cy >= rows) {
        const dy = canvas.height / rows;
        ctx.putImageData(ctx.getImageData(0, dy, canvas.width, canvas.height - dy), 0, 0);
        ctx.fillStyle = color(paper);
        ctx.fillRect(0, h - h / rows, w, h / rows);
        cy = rows - 1;
        if (c64)
          for (const start of [1024, 55296]) {
            memory.copyWithin(start, start + 40, start + 1000);
            memory.fill(start === 1024 ? 32 : ink, start + 960, start + 1000);
          }
      }
      const index = cy * cols + cx;
      if (c64) {
        memory[1024 + index] = code >= 64 && code < 96 ? code - 64 : code;
        memory[55296 + index] = ink;
      }
      cell(index, c, ink);
      if (++cx >= cols) {
        cx = 0;
        cy++;
      }
    }
    if (newline) {
      cx = 0;
      cy++;
    }
  }
  const px = (a) => Math.floor(bbc ? (a * w) / 1280 : low ? a * 7 : a);
  const py = (b) =>
    Math.floor(bbc ? h - 1 - Math.floor((b * h) / 1024) : zx ? 175 - b : low ? b * 4 : b);
  function point(a, b) {
    const u = px(a),
      v = py(b);
    if (u < 0 || v < 0 || u >= w || v >= h) return -1;
    const rgb = ctx.getImageData(u * (trs ? 4 : 1), v * (trs ? 4 : 1), 1, 1).data;
    const filled = rgb[0] || rgb[1] || rgb[2];
    if (trs) return filled ? -1 : 0;
    if (zx) {
      const background = color(paper);
      const hex =
        background.length === 4
          ? background
              .slice(1)
              .split('')
              .map((v) => v + v)
              .join('')
          : background.slice(1);
      return ((rgb[0] << 16) | (rgb[1] << 8) | rgb[2]) === parseInt(hex, 16) ? 0 : 1;
    }
    return filled ? ink : 0;
  }
  function draw(op, args) {
    let [a, b, c] = args.map(Math.trunc);
    if (op === 'BEEP' || op === 'SOUND') {
      tone(op, args);
      return;
    }
    switch (op) {
      case 'MODE': {
        const mode = [
          [640, 256, 80],
          [320, 256, 40],
          [160, 256, 20],
          [640, 250, 80],
          [320, 256, 40],
          [160, 256, 20],
          [320, 250, 40],
          [320, 250, 40],
        ][a];
        if (!mode) throw Error('Unsupported MODE');
        [w, h, cols] = mode;
        rows = h === 250 ? 25 : 32;
        resize();
        return;
      }
      case 'HGR':
      case 'HGR2':
      case 'GR':
      case 'TEXT':
        low = op === 'GR';
        ink = 15;
        wipe();
        return;
      case 'HCOLOR':
        ink = [0, 12, 3, 15, 0, 9, 6, 15][a & 7];
        return;
      case 'BRIGHT':
        bright = a;
        return;
      case 'INK':
      case 'COLOR':
        ink = a;
        return;
      case 'GCOL':
        ink = b;
        return;
      case 'COLOUR':
        if (a >= 128) paper = a - 128;
        else ink = a;
        return;
      case 'PAPER':
        paper = a;
        return;
      case 'BORDER':
        canvas.style.borderColor = color(a);
        return;
      case 'CLS':
      case 'CLG':
      case 'HOME':
        wipe();
        return;
      case 'POKE':
        poke(a, b);
        return;
    }
    if (bbc && op === 'PLOT') {
      const type = a;
      a = b + (type & 4 ? 0 : x);
      b = c + (type & 4 ? 0 : y);
      op = type >= 64 ? 'PLOT' : type & 3 ? 'LINE' : 'MOVE';
    }
    if (zx && op === 'DRAW') {
      a += x;
      b += y;
    }
    ctx.fillStyle = ctx.strokeStyle = color(op === 'RESET' ? paper : ink);
    if (op === 'LINE' || op === 'DRAW') {
      ctx.beginPath();
      ctx.moveTo(px(x) + 0.5, py(y) + 0.5);
      ctx.lineTo(px(a) + 0.5, py(b) + 0.5);
      ctx.stroke();
    } else if (op === 'CIRCLE') {
      if (c < 0 || c > 1024) throw Error('Invalid radius');
      ctx.beginPath();
      ctx.arc(px(a), py(b), c, 0, Math.PI * 2);
      ctx.stroke();
    } else if (op !== 'MOVE') ctx.fillRect(px(a), py(b), low ? 7 : 1, low ? 4 : 1);
    x = a;
    y = b;
  }
  return {
    draw,
    write,
    column: () => cx,
    point,
    key: readKey,
    peek: (a) => {
      if (a < 0 || a >= 65536) throw Error('Illegal PEEK');
      return memory[Math.trunc(a)];
    },
  };
}
