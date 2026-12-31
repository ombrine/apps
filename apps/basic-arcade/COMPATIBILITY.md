# BASIC Arcade 5 compatibility

The five vintage targets run plain BASIC source. Each implements a subset
of its dialect. A program running here does not establish that it will
run on original hardware. No original ROMs are bundled.

| Target and cartridge ID | Tested example | Additional support | Known gaps |
|---|---|---|---|
| BASIC Arcade · `arcade` | Dodge and Gem Lift | Existing interpreter, sprites, 30 Hz game callbacks, touch controls | Original Arcade limits apply |
| TRS-80 Model I Level II · `trs80-level2` | Star field | 128×48 blocks, SET, RESET, POINT, PRINT @, INKEY$, IF/ELSE, ON GOSUB, positive integer RND | No PRINT USING, cassette, TRON or error trapping |
| Applesoft · `applesoft` | String art | HGR, HGR2, HCOLOR, HPLOT TO, GR, COLOR, PLOT, GET | No page switching, composite colour artefacts, shape tables or DOS |
| ZX Spectrum · `spectrum` | Orbit | LET, one-based arrays, GO SUB, string slices, PLOT, relative DRAW, CIRCLE, PRINT AT, PAUSE, BEEP | No attribute clash, slice assignment, fixed-width strings, token keyboard or tape |
| BBC BASIC · `bbc` | Fan | REPEAT/UNTIL, named procedures, LOCAL, expression functions, MOVE, DRAW, GCOL, MODE, SOUND | Approximate modes, palette and tones. No teletext, assembler or OS calls |
| Commodore BASIC V2 · `c64` | Colour bars | GET, PEEK and POKE in private memory, screen codes at 1024, colours at 55296, border and background at 53280 and 53281 | Partial PETSCII. No VIC-II sprites, SID, SYS, disk or ROM |

## What was checked

All six starter programs were run on the Pixel 10a. Desktop checks included
switching targets, saving and reopening a C64 project, and stopping a live
TRS-80 loop. The interpreter tests exercise the five starters, cartridge
round trips, subroutines, DATA, arrays, prompted input, selected target
semantics, error paths and yielding. They do not measure cycle timing,
audio fidelity or the proportion of historical software supported.
The sound commands require Web Audio and have not been verified audibly.

## Writing and exchanging listings

Vintage programs accept numbered listings and direct statements. Separate
statements with a colon. Use spaces around keywords for best results.
The parser accepts a few common compact Microsoft forms. Use uppercase
keywords and distinct short variable names. Variable names are folded to
uppercase. The Microsoft profiles use the first two name characters plus
type suffix. Character encodings, precision, random sequences, PRINT
spacing and key timing differ from the original systems. Unsupported
syntax may be rejected or interpreted differently.

The vintage interpreter limits programs to 24,000 characters, 650 lines,
512 characters per line, 4096 array elements and 64 active calls.
Long-running programs yield control to the UI. Stop leaves the display
and variables available for inspection. Run starts a fresh machine.

Arcade exports version 1 as before. Vintage projects use version 2 and
must name a target. Version 2 accepts an optional eight-sprite array.
Cartridge version is separate from the Ombrine installation package format.

```json
{"format":"basic-arcade","version":2,"target":"trs80-level2","code":"10 PRINT 2+2"}
```

## Reference material

- [Radio Shack Level II BASIC Reference Manual](https://manuals.plus/m/99d193bf76bc8e417d79b74f17395f41d95ce213cc037cc2d98f1f6587969176.pdf)
- [Applesoft II Reference Manual](https://mirrors.apple2.org.za/ftp.apple.asimov.net/documentation/programming/basic/Applesoft_Reference_Manual_1978-%20bluebook.pdf)
- [Sinclair ZX Spectrum BASIC Programming](https://worldofspectrum.org/ZXBasicManual/)
- [BBC Microcomputer System User Guide](https://bbc.nvg.org/doc/BBCUserGuide-1.00.pdf)
- [Commodore 64 User's Guide](https://www.homecomputermuseum.nl/wp-content/uploads/2020/04/Commodore-64_Users-Guide-1982.pdf)

## Desktop session, release 6

The twelve additional listings in the README were exercised on desktop
Ombrine. The vintage targets still implement a subset of each dialect.
Desktop arrows map to A, W, S, D for the vintage targets. C64 GET returns
uppercase letters for unshifted letter keys. Key input is buffered up to
32 characters. Play view keeps the program running when you change view.

## Release 7

PRINT TAB(n) uses zero-based columns on TRS-80 and C64, and one-based
positions on Applesoft. A tab behind the cursor adds no spaces. The
interpreter accepts positions from 0 to 255. Text wrapping and control
characters still use the app's display model.

References include the [TRS-80 Level II reference](https://www.trs-80.com/sub-reference-level-2-basic.htm),
[Applesoft manual](https://www.duxburysystems.org/downloads/library/texas/apple/manuals/as2bprm.pdf#page=34)
and [C64 TAB examples](https://www.c64-wiki.com/wiki/TAB).
