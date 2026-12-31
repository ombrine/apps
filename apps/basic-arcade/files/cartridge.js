/* SPDX-License-Identifier: Apache-2.0 */
var Cartridge = (function () {
  'use strict';
  var colors = [
    '#10141e',
    '#263452',
    '#563865',
    '#26645f',
    '#9a4f3c',
    '#61595e',
    '#b3bab5',
    '#f2f4dc',
    '#fa586a',
    '#ff9d59',
    '#ffda71',
    '#9fe062',
    '#54d9c6',
    '#62a8ef',
    '#b292eb',
    '#ffaad1',
  ];
  var examples = {
    arrays:
      'DIM TONE(3,3)\nFOR Y=0 TO 3\n  FOR X=0 TO 3\n    TONE(X,Y)=4*Y+X\n  NEXT X\nNEXT Y\nFOR Y=0 TO 3\n  FOR X=0 TO 3\n    RECT 9+28*X,9+28*Y,26,26,TONE(X,Y)\n  NEXT X\nNEXT Y',
    hello:
      '10 INPUT NAME$\n20 PRINT "HELLO, " + NAME$\n30 FOR I = 1 TO 5\n40 PRINT I, I * I\n50 NEXT I',
    pixels:
      'CLS 1\nFOR I = 0 TO 110 STEP 10\n  RECT I,I,8,8,8 + I MOD 7\nNEXT I\nTEXT 4,118,"PIXELS!",7',
    game: 'X = 60\nSUB UPDATE\n  X = MAX(0, MIN(120, X + BTN(3) - BTN(0)))\nEND SUB\nSUB DRAW\n  CLS 1\n  RECT X,60,8,8,11\nEND SUB',
    dodge: [
      "' DODGE / move left and right, avoid the falling embers.",
      "' Change SPEED or redraw sprite 0, then Run.",
      'SPEED = 2',
      'X = 60',
      'Y = -8',
      'E = RND(120)',
      'SCORE = 0',
      'OVER = 0',
      '',
      'SUB UPDATE',
      '  IF OVER AND BTN(4) THEN Y = -8',
      '  IF OVER AND BTN(4) THEN SCORE = 0',
      '  IF OVER AND BTN(4) THEN OVER = 0',
      '  IF OVER THEN END',
      '  X = MAX(1, MIN(119, X + 3 * (BTN(3) - BTN(0))))',
      '  Y = Y + SPEED + INT(SCORE / 6)',
      '  IF Y > 127 THEN SCORE = SCORE + 1',
      '  IF Y > 127 THEN E = RND(120)',
      '  IF Y > 127 THEN Y = -8',
      '  IF Y > 101 AND Y < 117 AND ABS(X-E) < 7 THEN OVER = 1',
      'END SUB',
      '',
      'SUB DRAW',
      '  CLS 1',
      '  FOR I = 0 TO 120 STEP 8',
      '    PSET I,123,5',
      '  NEXT I',
      '  TEXT 4,3,"DODGE   " + STR(SCORE),7',
      '  SPR 0,X,109',
      '  SPR 1,E,Y',
      '  IF OVER THEN RECT 12,48,104,27,0',
      '  IF OVER THEN TEXT 31,51,"SHIP LOST",8',
      '  IF OVER THEN TEXT 23,62,"A TO RETRY",7',
      'END SUB',
    ].join('\n'),
  };
  function blank() {
    return '00000000';
  }
  function sprites() {
    var s = [];
    for (var i = 0; i < 8; i++) {
      var r = [];
      for (var j = 0; j < 8; j++) r.push(blank());
      s.push(r);
    }
    return s;
  }
  function demo() {
    var s = sprites();
    s[0] = [
      '000cc000',
      '000cc000',
      '00c77c00',
      '00c77c00',
      '0cccccc0',
      'cc0cc0cc',
      'c00aa00c',
      '00099000',
    ];
    s[1] = [
      '00088000',
      '008a8000',
      '089aa800',
      '89a77980',
      '089aa980',
      '00899800',
      '00088000',
      '00000000',
    ];
    return { format: 'basic-arcade', version: 1, code: examples.dodge, sprites: s };
  }
  function encode(code, s, target) {
    var p = { format: 'basic-arcade', version: 1, code: code, sprites: s };
    if (target && target !== 'arcade') {
      if (!Object.prototype.hasOwnProperty.call(Targets, target)) throw Error('Unknown target');
      p.version = 2;
      p.target = target;
    }
    return JSON.stringify(p, null, 2);
  }
  function decode(text) {
    if (typeof text !== 'string' || text.length > 160000)
      throw new Error('Cartridge text is too large');
    var p = JSON.parse(text);
    if (
      !p ||
      p.format !== 'basic-arcade' ||
      ![1, 2].includes(p.version) ||
      typeof p.code !== 'string'
    )
      throw new Error('Expected a BASIC Arcade cartridge');
    var id = p.version === 1 ? 'arcade' : p.target;
    if (
      typeof id !== 'string' ||
      (id !== 'arcade' && !Object.prototype.hasOwnProperty.call(Targets, id))
    )
      throw Error('Unknown cartridge target');
    if (p.version === 2 && p.sprites === undefined) p.sprites = sprites();
    if (!Array.isArray(p.sprites) || p.sprites.length !== 8) throw Error('Expected eight sprites');
    p.sprites.forEach(function (s) {
      if (!Array.isArray(s) || s.length !== 8) throw new Error('Each sprite needs eight rows');
      s.forEach(function (r) {
        if (typeof r !== 'string' || !/^[0-9a-f]{8}$/.test(r))
          throw new Error('Each row needs eight lowercase hex digits');
      });
    });
    if (id === 'arcade') Basic.compile(p.code);
    else Classic.compile(p.code, id);
    return { code: p.code, sprites: p.sprites, target: id };
  }
  var brief =
    'Help me develop this BASIC Arcade v1 cartridge. Return the complete JSON without Markdown fences if editing the cartridge; preserve format, version and any unchanged sprites. The code is a string. sprites is 8 arrays of 8 strings, each 8 lowercase hex digits (0 is transparent). BASIC has one statement per line: LET or assignment, PRINT, INPUT, IF … THEN (one statement, no ELSE), FOR … TO … STEP / NEXT, END, REM. Use numbered lines only with GOTO. For games, unnumbered setup runs once; SUB UPDATE and SUB DRAW (each closed with END SUB) run at 30 Hz. END in a sub returns early. 128×128 graphics: CLS c, PSET x,y,c, RECT x,y,w,h,c, SPR n,x,y, TEXT x,y,s,c. Colors 0–15. BTN(0–4): left, up, down, right, action. Functions: INT, ABS, RND, MIN, MAX, BTN, STR, LEN. No JavaScript, imports, or network.';
  return {
    colors: colors,
    examples: examples,
    sprites: sprites,
    demo: demo,
    encode: encode,
    decode: decode,
    brief: brief,
  };
})();
