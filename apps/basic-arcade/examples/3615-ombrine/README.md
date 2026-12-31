# 3615 OMBRINE

An offline French videotex directory for BASIC Arcade 7, written in the
Commodore BASIC V2 profile. Explore the fictional town of Bellune on
18 October 1986. All 18 pages, links, search, history and messages run
in BASIC. No modem, network requests or live information.

## Play

Open 3615-Ombrine.html in a browser. The player embeds the BASIC Arcade
interpreter. The screen and keypad also accept clicks or taps. Press
9 for help in the standalone player. Use the text box below the keypad
to search or post, then press Enter or Envoi.

To run the cartridge inside BASIC Arcade, save your current work first.
Open Cartridge, paste the contents of 3615-Ombrine.json into Cartridge text,
select Load text, then Run. Alternatively, select Commodore BASIC V2
and paste 3615-Ombrine.bas in Code. Click the display for keyboard focus
after switching views. Use a physical keyboard for the cartridge.

| Key | Action |
| --- | --- |
| 1–6 | News, weather, transport, events, directory, classifieds |
| A / D | Previous or next page |
| L / B | Follow a link or go back through history |
| 0 | Main menu |
| 7 then E | Write a message on the local board |
| 8 | Search all services, titles and body text |
| # or period | Submit text in BASIC Arcade |
| * or / | Correct one character or cancel entry |

Try 8, type PHARE, submit, then choose 1 and follow L. Use unaccented
French in the cartridge. The board keeps six messages in memory and
resets every time you restart. There are no other connected users.

## Rebuild

From apps/basic-arcade/examples/3615-ombrine in the source tree, run
`python3 build.py /tmp/3615-ombrine` and `node check.cjs /tmp/3615-ombrine/3615-Ombrine.json`.
The included source bundle keeps the same layout. The interpreter and
license come from BASIC Arcade release 7. The player implements only the
display and keyboard interface that this listing needs.
