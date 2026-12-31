# Release 7 desktop regression checks

Import the package over a release 6 desktop test installation. Verify the
signing key matches and the Library shows release 7 after updating.
Select each target and replace the listing in Code. Ctrl+Enter runs it.

## C64 keyboard

```basic
10 INPUT N
20 INPUT M
30 GET K$:IF K$="" THEN 30
40 PRINT N+M;K$
```

Submit oops, then 1, then 2, using Return after each. Press D without
clicking. Expect one validation error, then 3D and Finished. Also try
this loop. Expect five spaces followed by X5Z on one line.

```basic
10 FOR I=5 TO 1:PRINT TAB(5);"X";I;TAB(1);"Z":NEXT I
```

## Spectrum

```basic
10 INPUT "READY";A$
20 IF INKEY$="" THEN GO TO 20
30 PRINT AT 0,0;"KEY ";A$
```

Enter abc, press Return, then Z. Expect KEY abc and Finished.
The next example should place HI on row 5 at column 3, YO on row 6
at column 0 and [] on row 7.

```basic
10 PRINT AT 5,3;"HI";AT 6,0;"YO":PRINT "[";("YES" AND 0);"]"
```

## TRS-80 editing

Run `10PRINT TAB(5);123`. Expect 123 after five spaces. Enter
`20 END` in Prompt, then LIST. Both rows should appear. Repeat with
a bare line numbered 20 in Code and add `30PRINT "B"` in Prompt.
Type 20 in Prompt to delete only that row.

Paste 101 numbered REM lines in Code. LIST should open at line 1.
Scroll to the bottom and check that line 101 is present.

## Applesoft

```basic
10 PRINT TAB(20);"X";TAB(2);"Y";TAB(41);"Z"
```

Expect XY starting at position 20 and Z at the start of the next row.
