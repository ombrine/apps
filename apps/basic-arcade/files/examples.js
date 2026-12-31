// SPDX-License-Identifier: Apache-2.0
// Original, editable listings. Each runs in its target's interpreter.
const Examples = {
  arcade: [
    [
      'Sky ferry',
      'Steer with left and right. Catch the orange parcels before they fall.',
      `X = 52
Y = 0
P = 64
SUB UPDATE
  X = MAX(0, MIN(104, X+3*(BTN(3)-BTN(0))))
  Y = Y+2
  IF Y=108 AND P>=X AND P<X+24 THEN SCORE=SCORE+1
  IF Y>=112 THEN P=4+RND(120)
  IF Y>=112 THEN Y=0
END SUB
SUB DRAW
  CLS 1
  FOR I=0 TO 15
    PSET (17*I) MOD 128,(I*29+Y) MOD 112,6
  NEXT I
  TEXT 4,3,"CARGO "+STR(SCORE),7
  RECT P-3,Y,7,6,9
  RECT P,Y,1,6,10
  RECT X,114,24,3,12
  RECT X+4,117,16,3,3
  RECT X,111,3,3,7
  RECT X+21,111,3,3,7
END SUB`,
    ],
    [
      'Pixel quilt',
      'Change the multiplier in the color formula to weave another pattern.',
      `CLS 0
FOR Y=0 TO 15
  FOR X=0 TO 15
    D=ABS(2*X-15)+ABS(2*Y-15)
    C=8+(3*INT(D/2)+X*Y) MOD 8
    RECT X*8,Y*8,7,7,C
    RECT X*8,Y*8,7,1,7
  NEXT X
NEXT Y`,
    ],
  ],
  'trs80-level2': [
    [
      'Moon ridge',
      'SET and RESET carve a crescent above a monochrome landscape.',
      `10 CLS
20 FOR X=0 TO 127
30 Y=INT(30+5*SIN(X/9)+3*COS(X/4))
40 FOR J=Y TO 47
50 IF J=Y OR RND(8)>J-Y THEN SET(X,J)
60 NEXT J
70 NEXT X
80 FOR X=78 TO 112
90 FOR Y=1 TO 22
100 IF (X-94)^2+3*(Y-11)^2<230 THEN SET(X,Y)
110 IF (X-101)^2+3*(Y-9)^2<213 THEN RESET(X,Y)
120 NEXT Y
130 NEXT X
140 PRINT @ 66,"MOON RIDGE"`,
    ],
    [
      'Number hunt',
      'Enter a guess from 1 to 100 in Prompt. Follow the hints.',
      `10 CLS
20 N=RND(100)
30 T=0
40 PRINT "FIND THE NUMBER FROM 1 TO 100"
50 INPUT "YOUR GUESS";G
60 T=T+1
70 IF G=N THEN 110
80 IF G<N THEN PRINT "HIGHER" ELSE PRINT "LOWER"
90 GOTO 50
110 PRINT "FOUND ";N;" IN ";T;" TRIES"`,
    ],
  ],
  applesoft: [
    [
      'Rose plotter',
      'Change the 5 on line 40 to 3 or 7 to change the petal count.',
      `10 HGR2
20 FOR J=1 TO 9
30 HCOLOR=1+J-3*INT(J/3)
35 FOR I=0 TO 360
40 T=I*3.14159265/180:R=(42+5*J)*COS(5*T)
50 X=140+INT(1.45*R*COS(T))
60 Y=96+INT(R*SIN(T))
70 IF I=0 THEN HPLOT X,Y
80 IF I>0 THEN HPLOT TO X,Y
90 NEXT I
100 NEXT J`,
    ],
    [
      'Lava tiles',
      'GR uses low resolution. Try changing the two sine frequencies.',
      `10 GR
20 FOR Y=0 TO 39
30 FOR X=0 TO 39
40 C=INT(7.5+3.5*SIN(X/3)+3.5*COS(Y/3))
50 COLOR=C
60 PLOT X,Y
70 NEXT X
80 NEXT Y`,
    ],
  ],
  spectrum: [
    [
      'Prism spiral',
      'Relative DRAW steps trace a widening spiral. Try a different turn angle.',
      `10 PAPER 0: BORDER 0: CLS
20 PLOT 128,88
30 FOR i=1 TO 120
40 INK 1+i-6*INT (i/6)
50 LET t=i*1.9
60 DRAW INT (i*COS t+.5),INT (i*SIN t+.5)
70 NEXT i`,
    ],
    [
      'Mirror type',
      'Type a word in Prompt. The program uses string slices to reverse it.',
      `10 PAPER 0: BORDER 0: CLS
20 INPUT "WORD";a$
30 LET b$=""
40 FOR i=LEN a$ TO 1 STEP -1
50 LET b$=b$+a$(i)
60 NEXT i
70 FOR i=1 TO 7
80 INK i: PRINT AT i+4,i;b$
90 NEXT i`,
    ],
  ],
  bbc: [
    [
      'Winter tree',
      'Each branch calls the same procedure twice. Adjust the angles on lines 90 and 100.',
      `10 MODE 1
20 PROCtree(640,20,1.5708,240,8)
30 END
40 DEF PROCtree(X,Y,A,L,N)
50 LOCAL U,V
60 U=X+L*COS(A):V=Y+L*SIN(A)
70 GCOL 0,1+N MOD 3
80 MOVE X,Y:DRAW U,V
90 IF N>1 THEN PROCtree(U,V,A+0.46,L*0.76,N-1)
100 IF N>1 THEN PROCtree(U,V,A-0.46,L*0.76,N-1)
110 ENDPROC`,
    ],
    [
      'Prime sieve',
      'Mark multiples in an array. The remaining 25 numbers are prime.',
      `10 MODE 1
20 DIM F(100)
30 PRINT "PRIMES UP TO 100"
40 FOR I=2 TO 10
50 FOR J=I*I TO 100 STEP I
60 F(J)=1
70 NEXT J
80 NEXT I
90 FOR I=2 TO 100
100 IF F(I)=0 THEN PRINT I
110 NEXT I`,
    ],
  ],
  c64: [
    [
      'Wave loom',
      'POKE writes blocks and their colors to separate areas of the C64 screen.',
      `10 POKE 53280,6:POKE 53281,0
20 PRINT CHR$(147)
30 FOR J=1 TO 12
40 FOR X=0 TO 39
50 Y=INT(6+J+5*SIN(X/5+J/4))
60 P=40*Y+X
70 POKE 55296+P,J+2
80 POKE 1024+P,160
90 NEXT X
100 NEXT J`,
    ],
    [
      'Night sketch',
      'Draw with W A S D or the arrows. Space changes color. Q finishes.',
      `10 POKE 53280,6:POKE 53281,0
20 PRINT CHR$(147)
30 X=20:Y=12:C=3
40 P=Y*40+X
50 POKE 55296+P,C:POKE 1024+P,160
60 GET K$:IF K$="" THEN 60
70 IF K$="Q" THEN END
80 IF K$="A" AND X>0 THEN X=X-1
90 IF K$="D" AND X<39 THEN X=X+1
100 IF K$="W" AND Y>0 THEN Y=Y-1
110 IF K$="S" AND Y<24 THEN Y=Y+1
120 IF K$=" " THEN C=C+1
130 IF C>15 THEN C=1
140 GOTO 40`,
    ],
  ],
};
