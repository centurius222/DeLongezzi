# DeLongezzi: quick start for Claude

Espresso-machine firmware (a GaggiMate fork) for one ESP32-S3 N16R8 board: both GaggiMate halves
in one program, no screen, the web page served from flash.

- Build: `bash scripts/build_webui.sh` after any change in `web/` (Node 20.19+ or 22.12+ with npm),
  then `pio run`.
- Update a board and keep its data: `pio run -t upload --upload-port /dev/serial/by-id/<board>`.
  `bash scripts/flash.sh /dev/serial/by-id/<board>` does the same after rebuilding the page. Always the
  full by-id path: two ESP32-S3 boards on USB look alike, and flashing the wrong one wipes it.
- Full release file (program + themes, videos, brew-button effects, profiles and bean list from `storage/`
  and `data/p`; writing it erases the board): `bash scripts/build_release.sh`. NVS stays blank, so a new
  board starts with the built-in defaults, which are the author's machine settings since v2.3.0
  (`Settings.h`, `constants.h`). Release steps: handover section 7 (first compare the machine's storage
  with `storage/` and `data/p`, then tag, build, test board, publish).
- Never commit or print Wi-Fi details or passwords: `/api/settings`, settings exports and flash
  backups contain them.
- Before changing anything, read "Traps and what they cost" in the handover below: each line
  there cost hours or data. Known open issues: section 12.

The full handover (docs/HANDOVER.md, the one copy to keep up to date):

@docs/HANDOVER.md
