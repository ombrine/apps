# BASIC Arcade (release 7)

An offline Ombrine app combining a small BASIC interpreter and a 128×128 fantasy console. Start with **Run** and the included Dodge cartridge, or read the built-in **Manual**. Everything ships locally. No model or network code is embedded.

Run the following command from this directory to test the interpreter with an Ombrine checkout's `cmd/jsrun`:

```sh
jsrun files/basic.js files/cartridge.js test/runtime.js
```

A `.ombrine` build can be made with Ombrine's `cmd/appcatalog pack` and your own private local seed. A manually imported build is not an official library entry. See the bundled Apache-2.0 license.

## Android verification

Tested on a Pixel 10a with Ombrine 0.6.0-apps-8a14fae15. That APK accepts
package formats 1 and 2. Use the format 2 packer from Ombrine revision
d791516bb for this build. The current Library preview uses format 3.
Both builds contain the same offline files and use separate test signers.

Device checks passed for import, reopen, Dodge movement and action restart,
editing sprite 0, saving and reopening, and the Manual's INPUT example.
The cartridge round trip used Select text, Ctrl+C via ADB, deletion,
Gboard paste and Load text. The original Dodge project was restored.
The handoff describes paths in the original source archive. Here the
regression test lives under this app's test directory.

## Gem Lift

Choose Gem Lift from Examples or the Manual, press Run and choose Play view.
Use the arrows to steer, down for fast fall, up for instant drop and A
(space or Z) to rotate. Fill rows or stack three gems of one color.
The cartridge in files/gem-lift.js uses DIM for column heights and a two-dimensional board.
Run all test suites from this directory with the Ombrine JavaScript engine.

```sh
jsrun -timeout 15s files/basic.js files/targets.js files/classic.js files/cartridge.js files/gem-lift.js files/examples.js test/runtime.js test/arrays.js test/lift.js test/classic.js test/examples.js
```

## Arrays (release 4)

Select **DIM color grid** in Examples. Declare one list or grid per line
with inclusive upper bounds, such as `DIM A(5)` or `DIM MAP$(7,7)`.
Numeric and text arrays have separate storage from scalar variables.
The interpreter allows 4096 cells total per run. Cartridge JSON remains v1.
Older interpreters require an upgrade to run programs that use DIM.

## Targets (release 5)

Choose **Target** above Run. Each vintage target opens a runnable example.
Use **Blank listing** to start a new program. Open **Manual** for the selected
machine's dialect and limits. Switching stops execution and keeps a separate
draft for each target in this page. Only the single project saved with
**Save locally** survives closing the page. Use Cartridge to export others.

The [compatibility matrix](COMPATIBILITY.md) describes the tested subset.
Target metadata and examples live in files/targets.js. The vintage parser
and runtime are in files/classic.js and the canvas adapter is in
files/display.js. Arcade continues to use files/basic.js.

## Desktop examples (release 6)

Pick a target and a listing from **Examples**. Use **Ctrl+Enter** to run
from the editor and **Esc** to stop. The input field takes focus when a
program asks a question. Changing targets keeps each draft in memory.
Changing examples replaces the current draft and asks before discarding
edits. The app still has one persistent save slot. Export additional
projects through Cartridge.

| Target | Graphics | Second program |
| --- | --- | --- |
| BASIC Arcade | Pixel quilt | Sky ferry, a keyboard game |
| TRS-80 Level II | Moon ridge | Number hunt, an interactive guessing game |
| Applesoft | Rose plotter | Lava tiles, a low-resolution palette demo |
| ZX Spectrum | Prism spiral | Mirror type, a string and input demo |
| BBC BASIC | Winter tree | Prime sieve, an array exercise |
| Commodore BASIC V2 | Wave loom | Night sketch, a keyboard drawing program |

These original listings live in files/examples.js. They were run in
desktop Ombrine and are covered by test/examples.js. Their behaviour on
the original hardware has not been tested.

## Desktop fixes (release 7)

After answering INPUT, you can use GET or INKEY$ without clicking the
display first. LIST opens at the top and includes the entire listing.
Vintage Prompt edits now accept compact numbered code such as
`10PRINT 123`. Enter just a number to remove that line.

PRINT supports TAB on TRS-80, Applesoft and C64. Spectrum accepts
multiple AT items and returns an empty string for a false string AND.
C64 FOR loops run at least once. See [desktop checks](test/desktop.md)
for short programs that exercise the changes.
