# DeLongezzi: quick start for coding assistants

Espresso-machine firmware (a GaggiMate fork) for one ESP32-S3 N16R8 board: both GaggiMate halves
in one program, no screen, the web page served from flash.

**Read [docs/HANDOVER.md](docs/HANDOVER.md) before changing anything**, starting with its "Start here"
list. It is the one full copy: how the code works, how each part (probe, pressure sensor, pump, heater,
water level, scale) is driven and how to change it (section 13), the traps that cost hours or data
(section 8), the release steps (section 7) and the open issues (section 12).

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
- Test tools (bench build, fake scale, test scripts, release checks): `tools/bench/README.md`.

This file (`AGENTS.md`) is read by most coding assistants (Copilot, Codex, Cursor and others);
`CLAUDE.md` (Claude Code) and `GEMINI.md` (Gemini CLI) load it and the handover. Keep the quick start
here only.
