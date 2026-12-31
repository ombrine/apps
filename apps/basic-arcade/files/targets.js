// SPDX-License-Identifier: Apache-2.0
var Targets = {
  arcade: { name: 'BASIC Arcade', width: 128, height: 128 },
  'trs80-level2': {
    name: 'TRS-80 Level II',
    width: 128,
    height: 48,
    cols: 64,
    rows: 16,
    help: 'SET(X,Y) lights a block. RESET(X,Y) clears it and POINT(X,Y) reads it. PRINT @ uses a position from 0 to 1023. INKEY$ polls the keyboard. RND(6) gives 1 to 6. Try IF X THEN 100 ELSE 200.',
    limits: 'No cassette, PRINT USING, error traps or machine code.',
    commands: { CLS: 0, SET: 2, RESET: 2 },
    title: 'Star field',
    code: `10 CLS
20 FOR I=1 TO 160
30 SET(RND(128)-1,RND(48)-1)
40 NEXT I
50 PRINT @ 411," STAR FIELD "
60 END`,
  },
  applesoft: {
    name: 'Applesoft BASIC',
    width: 280,
    height: 192,
    cols: 40,
    rows: 24,
    help: 'HGR and HGR2 select high resolution. Use HCOLOR= and HPLOT X,Y TO X,Y. GR selects low resolution with COLOR= and PLOT. HOME clears text. RND(1) gives a fraction.',
    limits: 'Approximate colours. No composite artefacts, shape tables, DOS or mixed text pages.',
    commands: { HGR: 0, HGR2: 0, GR: 0, HOME: 0, TEXT: 0, HCOLOR: 1, COLOR: 1, PLOT: 2 },
    title: 'String art',
    code: `10 HGR2
20 FOR I=0 TO 190 STEP 5
30 HCOLOR=1+INT(I/5)-3*INT(I/15)
40 HPLOT 0,I TO I,191
50 HPLOT 279,191-I TO 279-I,0
60 NEXT I`,
  },
  spectrum: {
    name: 'ZX Spectrum',
    width: 256,
    height: 192,
    cols: 32,
    rows: 24,
    help: 'Use LET to assign, GO TO and GO SUB to branch. Arrays start at 1. RND is a fraction. PLOT starts at the lower left of the 176-line graphics area. DRAW uses offsets. Try INK, PAPER, BORDER, CIRCLE, PRINT AT, PAUSE and INKEY$.',
    limits:
      'No attribute clash, token keyboard, slice assignment or fixed-width character arrays. BEEP needs browser audio support.',
    commands: {
      CLS: 0,
      INK: 1,
      PAPER: 1,
      BORDER: 1,
      BRIGHT: 1,
      PLOT: 2,
      DRAW: 2,
      CIRCLE: 3,
      BEEP: 2,
      PAUSE: 1,
    },
    title: 'Orbit',
    code: `10 PAPER 0: BORDER 1: CLS
20 FOR i=1 TO 6
30 INK i
40 LET r=i*12
50 CIRCLE 128,88,r
60 NEXT i
70 INK 7: PRINT AT 10,13;"ORBIT"`,
  },
  bbc: {
    name: 'BBC BASIC',
    width: 320,
    height: 256,
    cols: 40,
    rows: 32,
    help: 'Use MODE 0 to 7, GCOL 0,c, MOVE and DRAW. Graphics coordinates span 1280 × 1024. Define procedures with DEF PROCname, LOCAL and ENDPROC. REPEAT ends at UNTIL. RND(1) returns a fraction and RND(6) rolls a die.',
    limits:
      'Approximate palettes and modes. No teletext, assembler, files or OS calls. SOUND approximates a single tone.',
    commands: { CLS: 0, CLG: 0, MODE: 1, GCOL: 2, COLOUR: 1, MOVE: 2, DRAW: 2, PLOT: 3, SOUND: 4 },
    title: 'Fan',
    code: `10 MODE 1
20 I=0
30 REPEAT
40 PROCfan(I)
50 I=I+32
60 UNTIL I>1279
70 END
80 DEF PROCfan(X)
90 LOCAL C
100 C=1+(X DIV 32) MOD 3
110 GCOL 0,C
120 MOVE 640,0
130 DRAW X,1020
140 ENDPROC`,
  },
  c64: {
    name: 'Commodore BASIC V2',
    width: 320,
    height: 200,
    cols: 40,
    rows: 25,
    help: 'Use PRINT CHR$(147) to clear, GET K$ for a key and RND(1) for a fraction. PEEK and POKE operate on a private 64 KiB buffer. Try screen codes at 1024, colour RAM at 55296, border at 53280 and background at 53281.',
    limits:
      'Screen codes are approximate. No VIC-II sprites, SID, full PETSCII, ROM, SYS or disk drives.',
    commands: { POKE: 2 },
    title: 'Colour bars',
    code: `10 POKE 53280,6:POKE 53281,0
20 PRINT CHR$(147)
30 FOR I=0 TO 799
40 C=1+INT(I/80)
50 POKE 55296+I,C
60 POKE 1024+I,160
70 NEXT I
80 PRINT "COLOUR BARS"`,
  },
};
