// Written by Codex (AI coding agent) for Ombrine. Apache-2.0.
function piece(c, p) {
  c.save();
  const ink = "#102f32",
    light = "#fff9e6";
  c.fillStyle = p > 0 ? light : ink;
  c.strokeStyle = p > 0 ? ink : "#f6e8c8";
  c.lineWidth = p > 0 ? 3.5 : 2.5;
  c.lineJoin = "round";
  c.lineCap = "round";
  function path(coords, fill = true) {
    c.beginPath();
    for (let i = 0; i < coords.length; i += 2) {
      if (!i) c.moveTo(coords[i], coords[i + 1]);
      else c.lineTo(coords[i], coords[i + 1]);
    }
    if (fill) {
      c.closePath();
      c.fill();
    }
    c.stroke();
  }
  function dot(x, y, r) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  switch (Math.abs(p)) {
    case 1:
      path([29, 77, 39, 58, 40, 44, 60, 44, 61, 58, 71, 77]);
      dot(50, 34, 15);
      path([35, 49, 65, 49], false);
      break;
    case 2:
      path([
        23, 77, 32, 63, 49, 52, 53, 42, 30, 51, 17, 45, 20, 37, 39, 20, 36, 9,
        51, 17, 60, 10, 61, 21, 73, 30, 79, 47, 78, 76,
      ]);
      path([63, 33, 69, 46, 68, 61], false);
      dot(41, 32, 2);
      break;
    case 3:
      dot(50, 15, 6);
      path([
        26, 76, 37, 58, 29, 44, 32, 33, 50, 18, 68, 33, 71, 44, 63, 58, 74, 76,
      ]);
      path([50, 42, 62, 29], false);
      path([32, 58, 68, 58], false);
      break;
    case 4:
      path([
        24, 75, 31, 64, 33, 44, 21, 36, 21, 17, 33, 17, 33, 27, 44, 27, 44, 17,
        56, 17, 56, 27, 67, 27, 67, 17, 79, 17, 79, 36, 67, 44, 69, 64, 76, 75,
      ]);
      path([33, 44, 67, 44], false);
      path([31, 64, 69, 64], false);
      break;
    case 5:
      path([
        29, 75, 32, 62, 16, 30, 35, 44, 32, 20, 44, 40, 50, 14, 56, 40, 68, 20,
        65, 44, 84, 30, 68, 62, 71, 75,
      ]);
      for (const [x, y] of [
        [16, 30],
        [32, 20],
        [50, 14],
        [68, 20],
        [84, 30],
      ])
        dot(x, y, 4);
      path([32, 61, 68, 61], false);
      break;
    case 6:
      path([
        46, 33, 46, 21, 37, 21, 37, 14, 46, 14, 46, 6, 54, 6, 54, 14, 63, 14,
        63, 21, 54, 21, 54, 33,
      ]);
      path([
        27, 76, 31, 61, 19, 44, 20, 34, 30, 28, 40, 29, 50, 39, 60, 29, 70, 28,
        80, 34, 81, 44, 69, 61, 73, 76,
      ]);
      path([50, 39, 50, 60], false);
      path([31, 61, 69, 61], false);
      break;
  }
  const w = Math.abs(p) === 1 ? 24 : 31;
  path([50 - w, 86, 54 - w, 74, 46 + w, 74, 50 + w, 86]);
  c.restore();
}
function draw(canvas, s, flipped, last, cursor, selected, legal) {
  const c = canvas.getContext("2d");
  c.fillStyle = "#153f3d";
  c.fillRect(0, 0, 1000, 1000);
  c.font = "bold 23px sans-serif";
  c.textAlign = "center";
  const targets = legal.filter((m) => m.from === selected);
  for (let i = 0; i < 64; i++) {
    const j = flipped ? 63 - i : i,
      col = j % 8,
      row = j >> 3,
      x = 40 + col * 115,
      y = 40 + row * 115;
    c.fillStyle = "#f6edd6";
    if (!col) c.fillText(String(8 - (i >> 3)), 20, y + 65);
    if (row === 7) c.fillText(Game.square(i)[0], x + 57, 986);
    c.fillStyle =
      i === selected
        ? "#f2b24c"
        : last && (last.from === i || last.to === i)
          ? "#e5d276"
          : (row + col) % 2
            ? "#539185"
            : "#f4e9cf";
    if (s.b[i] === 6 * s.turn && Game.check(s)) c.fillStyle = "#f08169";
    c.fillRect(x, y, 115, 115);
    if (targets.some((m) => m.to === i)) {
      c.beginPath();
      c.arc(x + 57.5, y + 57.5, s.b[i] ? 51 : 15, 0, Math.PI * 2);
      c.fillStyle = c.strokeStyle = "#1f504b";
      c.lineWidth = 7;
      if (s.b[i]) c.stroke();
      else c.fill();
    }
    if (s.b[i]) {
      c.save();
      c.translate(x + 5, y + 6);
      c.scale(1.05, 1.05);
      piece(c, s.b[i]);
      c.restore();
    }
    if (cursor === i) {
      c.strokeStyle = "#d95416";
      c.lineWidth = 7;
      c.strokeRect(x + 4, y + 4, 107, 107);
    }
  }
}
