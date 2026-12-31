// Written by Codex (AI coding agent) for Ombrine. Apache-2.0.
function stone(c, x, y, r, black) {
  c.fillStyle = "#986333";
  c.beginPath();
  c.arc(x + 2, y + 4, r, 0, Math.PI * 2);
  c.fill();
  const g = c.createRadialGradient(
    x - 0.32 * r,
    y - 0.38 * r,
    r * 0.05,
    x,
    y,
    r,
  );
  g.addColorStop(0, black ? "#555453" : "#ffffff");
  g.addColorStop(0.65, black ? "#262522" : "#f8f6ef");
  g.addColorStop(1, black ? "#12110f" : "#ccc3b3");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}
function draw(canvas, s, last, cursor) {
  const c = canvas.getContext("2d"),
    n = s.n,
    unit = 920 / n,
    a = 40 + unit / 2,
    b = 1000 - a;
  c.fillStyle = "#e6b570";
  c.fillRect(0, 0, 1000, 1000);
  c.lineWidth = 1.5;
  for (let i = 0; i < 185; i++) {
    const y = (i * 173) % 1000;
    c.strokeStyle = i % 2 ? "#eabb7c" : "#dfad69";
    c.beginPath();
    c.moveTo(0, y);
    c.bezierCurveTo(365, y + 13, 623, y - 9, 1000, y + 3);
    c.stroke();
  }
  c.font = "bold 23px sans-serif";
  c.textAlign = "center";
  c.strokeStyle = c.fillStyle = "#58391f";
  for (let i = 0; i < n; i++) {
    const v = a + i * unit;
    c.lineWidth = i === 0 || i === n - 1 ? 4 : 2;
    c.beginPath();
    c.moveTo(a, v);
    c.lineTo(b, v);
    c.moveTo(v, a);
    c.lineTo(v, b);
    c.stroke();
    c.fillText(String(n - i), 26, v + 8);
    c.fillText(Game.square(i, n)[0], v, 982);
  }
  const d = n === 9 ? 2 : 3;
  for (const y of [d, n - 1 - d, (n - 1) / 2])
    for (const x of [d, n - 1 - d, (n - 1) / 2]) {
      if ((x === (n - 1) / 2) !== (y === (n - 1) / 2)) continue;
      c.beginPath();
      c.arc(a + x * unit, a + y * unit, 7, 0, Math.PI * 2);
      c.fill();
    }
  s.b.forEach((v, i) => {
    const x = a + (i % n) * unit,
      y = a + Math.floor(i / n) * unit;
    if (v) stone(c, x, y, unit * 0.46, v === 1);
    if (i === last) {
      c.strokeStyle = v > 0 ? "#fff5dc" : "#a64222";
      c.lineWidth = 5;
      c.beginPath();
      c.arc(x, y, unit * 0.16, 0, Math.PI * 2);
      c.stroke();
    }
    if (i === cursor) {
      c.strokeStyle = "#b43516";
      c.lineWidth = 5;
      c.strokeRect(x - unit * 0.47, y - unit * 0.47, unit * 0.94, unit * 0.94);
    }
  });
}
