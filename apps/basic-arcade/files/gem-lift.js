// SPDX-License-Identifier: Apache-2.0
// An editable BASIC Arcade cartridge. All gameplay runs in the interpreter.
var GemLift = {
  format: 'basic-arcade', version: 1,
  sprites: [
    ['00000000','00000000','00000000','00000000','00000000','00000000','00000000','00000000'],
    ['00cccc00','0c77ccc0','c77ccccc','c7ccccc3','cccccc33','0cccc330','00cc3300','00033000'],
    ['00888800','0877ff80','877ff888','87ff8882','8ff88882','88888822','08288220','00222200'],
    ['000aa000','00a77a00','0a77aaa0','a77aaaa9','aaaaaa99','0aaaa990','00aa9900','00099000'],
    ['00000000','00000000','00000000','00000000','00000000','00000000','00000000','00000000'],
    ['00000000','00000000','00000000','00000000','00000000','00000000','00000000','00000000'],
    ['00000000','00000000','00000000','00000000','00000000','00000000','00000000','00000000'],
    ['00000000','00000000','00000000','00000000','00000000','00000000','00000000','00000000']
  ],
  code: `' GEM LIFT / a puzzle for BASIC Arcade
' Fill a row or stack three gems of one color.
' Left/right move. A turns. Down speeds up. Up drops.
' H stores heights. Row zero is the bottom.
DIM H(5)
DIM BOARD(5,11)
RESET = 1
SUB UPDATE
  TAP = BTN(4) AND NOT HELD
  HELD = BTN(4)
  IF OVER AND NOT TAP THEN END
  IF OVER THEN RESET = 1
  FOR I = 0 TO 5
    IF RESET THEN H(I) = 0
  NEXT I
  IF RESET THEN SCORE = 0
  IF RESET THEN TURNS = 0
  IF RESET THEN FLASH = 0
  IF RESET THEN NEWPAIR = 1
  IF RESET THEN N = 1 + RND(3)
  IF RESET THEN M = 1 + RND(3)
  IF RESET THEN TAP = 0
  RESET = 0
  OVER = 0
  FLASH = MAX(0, FLASH - 1)
  IF NEWPAIR THEN X = 2
  IF NEWPAIR THEN Y = 11
  IF NEWPAIR THEN R = 0
  IF NEWPAIR THEN CLOCK = 0
  IF NEWPAIR THEN A = N
  IF NEWPAIR THEN B = M
  IF NEWPAIR THEN N = 1 + RND(3)
  IF NEWPAIR THEN M = 1 + RND(3)
  IF NEWPAIR AND MAX(H(2),H(3)) >= 12 THEN OVER = 1
  NEWPAIR = 0
  IF OVER THEN END

  ' Check a turn, then a step, then the landing.
  DIR = BTN(3) - BTN(0)
  IF DIR <> LAST THEN WAIT = 0
  LAST = DIR
  STEPX = DIR * (WAIT = 0)
  IF WAIT > 0 THEN WAIT = WAIT - 1
  IF STEPX THEN WAIT = 4
  FOR PASS = 1 TO 3
    T = (R + TAP * (PASS = 1)) MOD 4
    DX = (T = 0) - (T = 2)
    DY = (T = 3) - (T = 1)
    U = X + STEPX * (PASS = 2)
    U = MAX(0, MIN(5, U))
    U = MAX(-DX, MIN(5-DX, U))
    V = MIN(11-DY, Y)
    FLOOR = MAX(H(U), H(U+DX)-DY)
    IF V >= FLOOR THEN X = U
    IF V >= FLOOR THEN Y = V
    IF V >= FLOOR THEN R = T
  NEXT PASS
  FAST = BTN(1) AND NOT UPOLD
  UPOLD = BTN(1)
  CLOCK = CLOCK + 1 + 8*BTN(2)
  LEVEL = MIN(9, 1 + INT(TURNS/8))
  IF FAST THEN Y = FLOOR
  IF NOT FAST AND CLOCK < 26 - 2*LEVEL THEN END
  CLOCK = 0
  Y = Y - 1
  IF Y >= FLOOR THEN END

  ' Drop the lower gem first. A bridge splits on landing.
  FOR J = 0 TO 1
    SECOND = ABS(J - (DY = -1))
    K = X + SECOND*DX
    GEM = A + SECOND*(B-A)
    BOARD(K,H(K)) = GEM
    H(K) = H(K) + 1
  NEXT J
  TURNS = TURNS + 1
  NEWPAIR = 1
  GAIN = 0
  ' A vertical pair can complete a triple just below the top.
  LOW = 12
  FOR I = 0 TO 5
    FOR J = 0 TO 1
      TOP = H(I)-1-J
      HIT = TOP >= 2 AND BOARD(I,TOP) = BOARD(I,TOP-1) AND BOARD(I,TOP) = BOARD(I,TOP-2)
      IF HIT AND J = 1 THEN BOARD(I,TOP-2) = BOARD(I,TOP+1)
      IF HIT THEN H(I) = H(I)-3
      IF HIT THEN GAIN = GAIN + 60
    NEXT J
    LOW = MIN(LOW,H(I))
  NEXT I

  ' Every row below the shortest column is full.
  GAIN = GAIN + 100*LOW
  FOR I = 0 TO 5
    H(I) = H(I)-LOW
    FOR J = 0 TO H(I)-1
      IF LOW THEN BOARD(I,J) = BOARD(I,J+LOW)
    NEXT J
  NEXT I
  SCORE = SCORE + 2 + GAIN
  IF GAIN THEN FLASH = 24
  IF GAIN THEN BONUS = GAIN
END SUB

SUB DRAW
  CLS 0
  RECT 4,6,60,114,1
  RECT 6,8,56,110,0
  FOR I = 0 TO 5
    FOR J = 0 TO 11
      PSET 11+9*I,112-9*J,1
      IF J < H(I) THEN SPR BOARD(I,J),7+9*I,109-9*J
    NEXT J
  NEXT I
  RECT 6,118,56,1,12
  TEXT 72,7,"GEM LIFT",10
  RECT 72,18,47,1,3
  TEXT 72,24,"NEXT",6
  SPR N,73,35
  SPR M,83,35
  TEXT 72,51,"SCORE",6
  TEXT 72,61,STR(SCORE),7
  TEXT 72,74,"LEVEL "+STR(LEVEL),12
  IF FLASH THEN TEXT 72,87,"+"+STR(BONUS),11
  TEXT 72,100,"A TURN",14
  TEXT 72,111,"UP DROP",14
  IF OVER THEN RECT 3,46,63,29,2
  IF OVER THEN TEXT 11,51,"SHAFT FULL",7
  IF OVER THEN TEXT 11,62,"A TO RETRY",10
  IF OVER OR NEWPAIR THEN END
  RECT 8+9*X,116-9*FLOOR,6,1,6
  RECT 8+9*(X+DX),116-9*(FLOOR+DY),6,1,6
  SPR A,7+9*X,109-9*Y
  SPR B,7+9*(X+DX),109-9*(Y+DY)
END SUB`
};
