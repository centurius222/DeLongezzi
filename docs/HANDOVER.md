# DeLongezzi: handover

For whoever picks this project up, person or AI. Last checked against the code: 2026-11-30
(v2.3.6). If this file and the code disagree, the code is right: fix this file, and move this date when you
check it all again.

Entry files: most coding assistants (Copilot, Codex, Cursor and others) read `AGENTS.md` in the repo
root, a short start that points here; `CLAUDE.md` (Claude Code) and `GEMINI.md` (Gemini CLI) load
`AGENTS.md` and this file. This file is the one full copy; the short start lives only in `AGENTS.md`.

**Start here:**
1. Section 1: what it is, what's released, and what's on main but not released yet.
2. Section 8, the traps: each line there cost hours or data. Read it before changing anything.
3. Section 2 (where things are), then sections 4 and 5 to build and flash.
4. Section 7 before any release, starting with its step (0).
5. Section 12: what's known and not fixed. The test tools: `tools/bench/README.md` (section 11).
6. Section 13 before changing or swapping a part, section 14 for DeLongezzi's own features (themes, backups,
   setup portal).

## 1. What it is
- Espresso-machine firmware forked from [GaggiMate](https://github.com/jniebuhr/gaggimate)
  (Caffinnova S.r.l.), for one **ESP32-S3 N16R8** board (16 MB flash, 8 MB PSRAM).
- License: CC BY-NC-SA 4.0 (`LICENSE`), the same as GaggiMate: non-commercial use only, with credit, and
  shared under the same license.
- GaggiMate's two halves run in one firmware (`-DGAGGIMATE_MERGED`): the display half (logic, web
  server, plugins) and the controller half (sensors, heater, pump, safety). They talk through an
  in-memory loopback (`lib/NanoPbComm/src/ble/LoopbackPair.h`) instead of Bluetooth.
- No screen (`-DGAGGIMATE_HEADLESS`): the web page, served from flash, is the only interface.
- Hardware: wired like GaggiMate's "Pro Lego Build" (`GM_PRO_LEGO` in
  `lib/GaggiMateController/src/ControllerConfig.h`). Boiler probe PT1000 through a MAX31865
  (3-wire), pressure through an ADS1115, pump dimmer with zero-cross sensing (PSM), heater SSR,
  water-level touch pin, Bluetooth scales.
- Released: v2.3.6 (tag `v2.3.6`, 2026-11-30), built with `scripts/build_release.sh`: v2.3.5 + the weight-stop
  fix (a scale below zero at the start no longer ends a shot early; section 9) and two green recommendations
  in Settings › Machine: Kf 1, and Pump Flow Coefficients 6.5, 1.1 for DeLonghi ECP, EC and Stilosa (the Pump
  Flow Calibration's "Not recommended" note removed). The built-in defaults are unchanged (Kf 0, pump 10.205,
  5.521). Theme backup: `delongezzi-themes-v2.3.6.json` (the same 66 themes and 8 effects). The machine's
  storage was compared first (no differences; the owner's 70 Grams profile and own settings left out on
  purpose); not flashed to a test board (the owner's call).
- v2.3.5 (tag `v2.3.5`, 2026-11-30): v2.3.4 + FLOW on
  the front page fixed (section 9): profile shots showed 0 there; with a scale they now show the scale's
  flow, and without a scale every FLOW display shows "--". Theme backup: `delongezzi-themes-v2.3.5.json`
  (the same 66 themes and 8 effects). Not flashed to a test board, and the machine's storage wasn't
  compared first (the owner's call: it was installed from the v2.3.4 release file the day before).
- v2.3.4 (tag `v2.3.4`, 2026-11-28): v2.3.3 + the
  author's 8 saved brew-button effects (`storage/fx.json`, copied from that machine's `/fx.json`) in the
  release file and in the theme backup (format 3, as the page's own backup). v2.3.0 to v2.3.3 had no
  effects, so 7 of the 66 themes pointed their brew button to effects that weren't there (section 8).
  Theme backup: `delongezzi-themes-v2.3.4.json` (the same 66 themes and the 8 effects). Not flashed to
  a test board (no spare plugged in).
- v2.3.3 (tag `v2.3.3`, 2026-11-28): the author's build
  990 = v2.3.2 + three page changes: Settings › Diagnostics gives the error code in words (section 9),
  Settings › Machine shows a "Default = …" line under 12 fields (section 9), and Settings › Calibration ›
  Pump Flow Calibration starts with a "Not recommended." note (it's the original GaggiMate calibration;
  keep the default values). Theme backup: `delongezzi-themes-v2.3.3.json` (the same 66 themes). Not
  flashed to a test board (the owner's call: page changes only, and that machine already ran the same code).
- v2.3.2 (tag `v2.3.2`, 2026-11-28): v2.3.1 with the built-in Thermal Feedforward Gain (Kf) 0, as on the
  author's machine. Not flashed to a test board (only that default changed).
- v2.3.1 (tag `v2.3.1`, 2026-11-28): the author's build 989 = v2.3.0 + no warning banner anywhere, a
  "● Health" light on every menu page instead (sections 9 and 10), a clearer heat-up check box, the
  link-timeout safety fix (section 9), Splash & Logo and the brew-button settings first in Settings ›
  Themes, and the Old style dashboard switch in Settings › Dashboard too. Written to a spare board
  (erased first, hash verified); its Wi-Fi check after that was left to the owner.
- v2.3.0 (2026-11-27): the author's build 987, with that machine's 66 themes, 13 brew-button videos,
  6 profiles and bean list in the release file, and that machine's settings as the firmware's built-in
  defaults (section 6); the theme fonts are in the page itself since then. (v2.2.4 before it: the
  v2.2.3 program, first built entirely from the repo.)

## 2. Where things are
| Path | What |
|---|---|
| `src/display/main.cpp` | boot order; both halves start here |
| `src/display/core/` | `Controller` (modes, processes, standby, errors), `Settings` (NVS), `ProfileManager` |
| `src/display/plugins/` | `WebUIPlugin` (web server, WebSocket, every `/api`), `ShotHistoryPlugin`, `BLEScalePlugin`, `ImprovPlugin`, `WaterLevelPlugin`, MQTT, HomeKit and others |
| `src/display/models/shot_log_format.h` | shot file and index layouts (the browser parses them byte by byte) |
| `src/display/webassets/` | the web page embedded in the firmware (generated by `embed_webui.py`, committed) |
| `lib/GaggiMateController/` | controller half: `peripherals/Heater.cpp` (PID and safety checks), pump, sensors, pins |
| `lib/NanoPbComm/` | protocol between the halves (`proto/gaggimate.proto`, nanopb) and its transports |
| `lib/WiFi`, `lib/NimBLE-Arduino`, `lib/ImprovWiFi`, `lib/ESPAsyncWebServer`, `lib/esp-arduino-ble-scales` | libraries kept in the repo because they are changed; each change is commented where it is |
| `lib/DlzLog` | the permanent log behind `/api/log` |
| `lib/NayrodPID` | the control math: `PressureController` (the pump model, pressure and flow control; section 9), `SimplePID` and `Autotune` (heater), Kalman filters |
| `web/` | the web app (Preact, Vite, Tailwind 4, daisyUI 5, Chart.js) |
| `web/src/demo/`, `web/demo.html`, `web/vite.demo.config.js` | the demo site: the same page with a fake machine in the browser |
| `web/fonts/` | the 10 theme fonts as loose files (v2.2.3 and v2.2.4 put them in the release file's storage). Since v2.3.0 the page carries its own copies (`web/src/assets/fonts`, 14 fonts) and the release doesn't pack these |
| `scripts/` | `build_webui.sh`, `embed_webui.py`, `auto_firmware_version.py`, `upload_fonts.py`, `analyze_coredump.py`, `flash.sh` (page build + program-only upload), `build_release.sh` (the full release file) |
| `data/p/` | the 6 starter profiles (the author's machine's, since v2.3.0) |
| `storage/` | the rest of the release file's storage: the 66 themes (`ct/`), the 13 brew-button videos (`vid/`), the 8 brew-button effects (`fx.json`, lands at `/fx.json`; since v2.3.4) and the bean list (`beans.json`, lands at `/beans.json`); their cache tags and the theme backup JSON are made by `build_release.sh` |
| `partitions_16mb.csv` | flash layout |
| `docs/` | this file, the parts list (`BOM.md`), `machines.md`, `max31865.md`, and the README's pictures and diagrams |
| `tools/bench/` | test tools: the bench build, the fake Bluetooth scale, the test scripts and the release checks (its README) |
| `tools/diagrams/` | the scripts that draw `docs/wiring-low-voltage.png` and `docs/wiring-high-voltage.png` (its README) |
| `tools/holiday-packs/` | helper scripts for making a holiday pack (its README) |
| `tools/ble_scale_xiao/`, `tools/bench_test_direct/`, `tools/eez-ui/` | side projects, not part of the build: a test Bluetooth scale (WeighMyBru) for a XIAO ESP32-S3, a standalone bench test program, and upstream GaggiMate's screen design (EEZ Studio; no screen here) |

Code comments name the author's private notes (`PLAN_976.md` to `PLAN_979.md`, `REVIEW_980.md`,
`BLE_FREEZE_FINDINGS.md`, `pins.txt`, files ending in `_PLAN.md` or `_PLAN.txt`, and others). They were never
published: the comment itself is the whole record.

## 3. How the parts talk
```
Browser (Preact app served from flash)
   │  WebSocket /ws: JSON {tp:"req:*"}           REST /api/*
   ▼
WebUIPlugin ──► Controller (modes, processes, settings, profiles)
                   │  Process: Brew / Manual / Grind / Steam / Pump
                   ▼
              GaggiMateClient ─ nanopb Frame ─► loopback (FreeRTOS queue)
                                                   ▼
                                           GaggiMateServer ─► GaggiMateController
                                                                ├ MAX31865 temperature, ADS1115 pressure
                                                                ├ heater SSR + PID, dimmed pump (PSM)
                                                                └ relays, buttons, safety
Back:  sensor frames ─► Controller callbacks ─► PluginManager events
       ─► WebUIPlugin sends evt:status every 500 ms ─► every /ws client ─► `machine` signal ─► pages
Scale: BLE (NimBLE) ─► BLEScalePlugin ─► Controller::onVolumetricMeasurement ─► stop by weight
```
- Storage: LittleFS holds shots `/h`, profiles `/p`, custom themes `/ct`, videos `/vid`, holiday
  files `/hol` (and the theme fonts on boards installed with v2.2.3 or v2.2.4), saved lists `/lists`, earlier runs' logs `/dlzlog`, the bean list
  `/beans.json` and the custom splash and logo pictures (`/splash.img`, `/logo.img`). NVS holds
  settings and Wi-Fi.
- Web state: the `machine` signal is fed by `evt:status`; the settings cache is dropped on
  `evt:changed`.

## 4. Build
Tools: PlatformIO with espressif32@6.12.0 (Arduino-ESP32 2.0.17 / ESP-IDF 4.4.7, precompiled, so
sdkconfig can't be changed), Node 20.19+ or 22.12+ (Vite 7), Python 3, bash and gzip (on Windows: WSL).
1. **Web page** (after any change in `web/`): `bash scripts/build_webui.sh`. It runs `npm ci` and
   the Vite build, gzips the files (`gzip -n`: no name or time, so a rerun without `web/` changes
   leaves the files as they are and a tag build keeps its version), and `embed_webui.py` writes
   `src/display/webassets/`.
2. **Firmware:** `pio run` (default env `delongezzi-single`). Output in
   `.pio/build/delongezzi-single/`: `firmware.bin`, `firmware.elf`, `bootloader.bin`, `partitions.bin`.
- Every library version is pinned in `platformio.ini`. A fresh clone builds the same code, with every
  symbol at the same address. The bytes still differ: the build time is built in (our
  `BUILD_TIMESTAMP`, "firmware built <time>", and HomeSpan's "Sketch Compiled" `__DATE__ __TIME__`),
  which shifts the merged text strings by a few bytes and every reference to them.
- The version comes from the git tag through `scripts/auto_firmware_version.py`: only `vX.Y.Z`
  is used, anything else (or no git) gives an empty version.

## 5. Flash
- Find the board: `ls /dev/serial/by-id/` shows `usb-Espressif_USB_JTAG_serial_debug_unit_<MAC>-if00`.
  Always pass that full path.
- **Update, keeping settings, Wi-Fi, shots, profiles, themes and videos:**
  `pio run -t upload --upload-port /dev/serial/by-id/<board>`. It writes the bootloader (0x0),
  partition table (0x8000), boot_app0 (0xe000) and program (0x10000), nothing else.
  Same with esptool: `esptool.py --chip esp32s3 --port <board> write_flash 0x10000 firmware.bin`.
- **Fresh install, wipes everything:**
  `esptool.py --chip esp32s3 --port <board> erase_flash && esptool.py --chip esp32s3 --port <board> write_flash 0x0 delongezzi-v2.3.6.bin`.
- Or from Chrome: https://centurius222.github.io/DeLongezzi/flasher/ (erase offered, then
  Wi-Fi over USB with Improv; our changes to the flasher are in section 7).

## 6. Flash layout and the release file
| Part | Start | Size | Holds |
|---|---|---|---|
| nvs | 0x9000 | 0x5000 | settings, Wi-Fi |
| app0 | 0x10000 | 4 MB | the program (no OTA: flashed by cable) |
| spiffs (LittleFS) | 0x410000 | 0xBE0000 | shots, profiles, themes, videos, fonts, logs and more (section 3) |
| coredump | 0xFF0000 | 64 KB | the last crash |

The release file `delongezzi-vX.Y.Z.bin` (16,711,680 bytes, written at 0x0) holds everything up to
the end of LittleFS. NVS is left blank, so it carries no Wi-Fi details or passwords.
`bash scripts/build_release.sh` makes it from the repo alone: `pio run`, then these two steps:
```sh
# data/ = storage/ (ct/<theme id>/, vid/<video id>/, fx.json, beans.json) + p/ (= data/p from the repo),
# and a cache tag in every theme and video folder (since v2.3.0 the fonts are in the page itself)
# (the script reads 0x10000, 0x410000 and 0xBE0000 from partitions_16mb.csv)
mklittlefs -c data -b 4096 -p 256 -s 0xBE0000 storage_all.bin
esptool.py --chip esp32s3 merge_bin -o delongezzi-vX.Y.Z.bin \
  0x0 bootloader.bin 0x8000 partitions.bin 0xe000 boot_app0.bin 0x10000 firmware.bin 0x410000 storage_all.bin
```
The merge keeps the flash settings PlatformIO wrote into the bootloader (DIO, 80 MHz, 16 MB; the
releases up to v2.2.3 passed the same values by hand).
Cache tags: the board sends a folder's `tag` file as the ETag of its pictures, video or fonts (and
the page puts a video's tag in its link), and a browser keeps its copy until the tag changes. So
the script makes every tag from the folder's files (`"h-<16 hex>"`): a changed file always gets a
new tag. Uploads on the board write their own (`"<millis>-<size>"`).
The script also writes the theme backup `delongezzi-themes-vX.Y.Z.json` from `storage/ct` and
`storage/fx.json` (format 3 of Settings › Custom Themes › Restore themes: themes in name order and the
brew-button effects, no videos; the effects since v2.3.4); it goes on
the release next to the .bin. Up to v2.2.3 it was a second copy in git (`themes/`, now removed);
the README links the one on a release.
Defaults (since v2.3.0): NVS stays blank in the release file, so a new board starts with the defaults
compiled into the firmware. `src/display/core/Settings.h` and `constants.h` hold the author's machine
settings there (marked `v2.3.0 (the owner)`), except Wi-Fi and hotspot details, passwords, the saved
scale, the tank calibration and counters; the heat-up check stays on and Manual starts at 93 °C.
Since v2.3.2 the default PID's last value, the Thermal Feedforward Gain (Kf), is 0 (`DEFAULT_PID` in
`constants.h`; v2.3.0 and v2.3.1 had 1). Kf above 0 turns on the heater's feedforward: during a shot
(Manual or profile, never a flush, hot water or steam) the heater adds power as soon as the pump moves
water, even up to 5 °C over target (#226, `Heater::loopPid`); Kf 0 switches that off. The PID autotune
overwrites Kf with 1000 ÷ the Heater Wattage field (default 1000 W, so 1), as upstream GaggiMate does
(`Heater::loopAutotune`, `CalibrationTab.jsx`).
The tools come with PlatformIO: `mklittlefs` is `~/.platformio/packages/tool-mklittlefs/mklittlefs`
(PlatformIO installs it only for `pio run -t buildfs`; the script runs that when it's missing),
`esptool.py` is `python3 ~/.platformio/packages/tool-esptoolpy/esptool.py`, and `boot_app0.bin` is in
`~/.platformio/packages/framework-arduinoespressif32/tools/partitions/`. The script picks each in
the version espressif32@6.12.0 uses (mklittlefs 1.203, tool-esptoolpy 2.40900 = esptool 4.9,
framework 3.20017 = Arduino 2.0.17) from whichever copy has it, since another ESP32 platform may
own the plain folders, and stops with a message if one is missing. `storage/` was taken out of
the v2.2.3 release file. To take a release file's storage out again (to check it, or to start from
it; leave out its `tag` files, the script makes them), unpack it (works for images mklittlefs made):
```sh
dd if=delongezzi-v2.3.6.bin of=storage.bin bs=4096 skip=$((0x410000/4096)) count=$((0xBE0000/4096))
mklittlefs -u data -b 4096 -p 256 -s 0xBE0000 storage.bin
```
Tested 2026-10-30: a fresh clone at `v2.2.3` built with these steps gives a file with the same
bootloader, partition table and boot_app0 byte for byte, the same code (every symbol at the same
address) and the same 217 storage files as the published v2.2.3; it was flashed to a board and
answered as DeLongezzi v2.2.3.

Tested 2026-10-30 with `storage/` in the repo: `bash scripts/build_release.sh` at tag `v2.2.3`
(with `storage/` and the script copied in) gives the same bootloader, partition table and
boot_app0 byte for byte, the same 217 storage files, and a program with all 17,812 symbols at the
same address that differs in 79 bytes only: the two build times inside it and the checksums over
them. In a fresh clone of `main` the script runs from start to end too.

Reproducible since 2026-10-30: the build time inside the program is the commit's time
(`SOURCE_DATE_EPOCH`, which the compiler also uses for `__DATE__`/`__TIME__`), and the build
folder and PlatformIO's packages folder get fixed names in the debug info, so the same commit
gives the same program byte for byte (tested on one PC: two fresh clones in different folders, a
plain `pio run` against the script, and a fresh PlatformIO folder with everything downloaded again). The storage image does not: mklittlefs stores each folder's
change time, which no program can set, so about 25 bytes differ per build while the files inside
are the same. The published SHA-256 checks the download; to check a rebuild, compare the program
part and unpack the storage (above).
- Only a clean build is reproducible: parts compiled earlier keep their old build times
  (`scripts/build_release.sh` always builds from clean).
- The permanent log's "firmware built …" line shows the commit's time, not when it was built.
  With uncommitted changes (or without git) it's the real time.
- The debug info names the repo `.` and PlatformIO's packages `/platformio/packages`. gdb and
  `analyze_coredump.py` still find functions and lines; to open framework sources in gdb:
  `set substitute-path /platformio/packages /home/<you>/.platformio/packages`.
- The first build downloads PlatformIO's espressif32@6.12.0 (toolchain, framework, tools) and the
  libraries (the PlatformIO registry; AsyncTCP from a GitHub tag). PlatformIO itself isn't pinned
  (6.2.0 and 6.1.19 gave the same program apart from its build time). For a build years from now
  those must still be online; keep a copy of `~/.platformio` and `.pio/libdeps` if that matters.
- The script stops if the committed web page (`src/display/webassets`) is missing or older than
  the last change in `web/` (demo files and .md left out): run `scripts/build_webui.sh` and commit.

## 7. Published sites
- **Repo `centurius222/DeLongezzi`:** `main` is the code. Branch `gh-pages` holds the landing page
  and `flasher/`: ESP Web Tools 10.4.0 (kept in the site, **patched by us**, see below),
  `manifest.json` (one part at offset 0, `new_install_prompt_erase: true`,
  `new_install_improv_wait_time: 30`) and the release `.bin`.
- **Our changes to ESP Web Tools** (`flasher/esp-web-tools/install-dialog-im156JnI.js` and
  `install-button.js`; redo them if ESP Web Tools is ever replaced):
  - After flashing a board put in flash mode with BOOT (GPIO0 strap low), restart it with the RTC
    watchdog (esptool's ESP32-S3 values) instead of the USB restart, which keeps it in flash mode;
    then reopen the port or find the board again among the page's ports (`__dlzReopen`, up to
    20 s), so the Wi-Fi step comes without unplugging. Tested on a board 2026-10-29.
  - A second `<esp-web-install-button wifi-only>` ("Change Wi-Fi" on the page) opens the Wi-Fi
    form directly when DeLongezzi answers.
  - Texts: "Erasing / This might take 1 minute.", the same-version menu item "Erase and reflash",
    "Update DeLongezzi (erases everything)" (the release file also overwrites NVS and storage),
    and "Bookmark the address: http://IP/" after Wi-Fi setup.
- **Commits:** author e-mail `234994531+centurius222@users.noreply.github.com` (GitHub's no-reply
  address, so no private e-mail ends up in the history); commits written with Claude end with a
  `Co-Authored-By: Claude …` line.
- **Version numbers:** `vX.Y.Z`, the last number for fixes (v2.2.5), the middle one for new
  features (v2.3.0). Only a plain `vX.Y.Z` tag gives the firmware a version (section 6).
- **New release:** (0) compare the machine's storage with `storage/` and `data/p` and copy in what's
  new or changed: themes and their pictures (`/api/custom-themes`, `/custom/<id>/page.webp` and
  `thumb.webp`), videos (`/api/videos`, `/vid/<id>/video` and `still`), effects (`/api/effects`, the
  whole `/fx.json`), the bean list (`/api/beans`), profiles (`req:profiles:list`), a custom splash or
  logo (`/api/splash`, `/api/logo`; 404 = none) and holiday packs (`/holidays/<id>/theme.css`).
  v2.3.0 to v2.3.3 went out without the effects because this step didn't exist; (1) tag `vX.Y.Z` on `main` (annotated: `git tag -a vX.Y.Z -m "DeLongezzi
  vX.Y.Z: <what changed>"`), not pushed yet; (2) at the tag on a clean tree,
  run `bash scripts/build_release.sh` (section 6), note its SHA-256; (3) flash the file to a test
  board, not a machine in use (erase first, as the Web Flasher does), and check: it boots as
  vX.Y.Z, the Web Flasher's Wi-Fi setup works, the themes and brew-button videos show; then push
  the tag (if the test fails, only the local tag has to go); (4) create the
  GitHub release by hand in the browser (no GitHub token on the build PC): the notes with the
  SHA-256, the `.bin` and `delongezzi-themes-vX.Y.Z.json` attached; (5) `gh-pages`: copy the new `.bin` into `flasher/` and delete the
  old one, update the version and file name in `manifest.json`, the version in
  `flasher/index.html` (title line, button, description) and on the landing page `index.html`,
  push; (6) check that the release's downloaded `.bin` and `flasher/delongezzi-vX.Y.Z.bin` have
  the SHA-256 from (2); (7) README: the file name in Flash the firmware (the download and the esptool line), the theme backup
  link in Optional extras and the clone line in Build from source; (8) this file: the "Released" line in
  section 1.
- **Demo, repo `centurius222/centurius222.github.io`:** it must sit at a site root, because the
  app's addresses all start with `/`. Build with
  `cd web && npx vite build --config vite.demo.config.js` (output `web/dist-demo/`), then copy it
  over the site folder, which keeps `custom/`, `vid/`, `holidays/fonts/`, README, LICENSE and
  `.nojekyll`. The fake machine is in `web/src/demo/`: `install.js` replaces the page's WebSocket,
  `/api` requests and uploads; `machine.js` is the machine; `shots.js` runs shots and writes the
  binary shot formats; `recorded.js` is sample data with every personal field replaced. The fake
  machine's status must carry every key the page reads (since v2.3.1 also `hf`, section 10), or that
  part of the page shows as unknown (the Health light grey). The demo starts with the release's
  brew-button effects (`storage/fx.json`, imported by `install.js`, since v2.3.4), so its themes' brew
  buttons show them.

## 8. Traps and what they cost
| Trap | Cost if missed | Do this |
|---|---|---|
| A full chip erase (`pio run -t erase`, or `scripts/flash.sh` until 2026-10-30) before uploading the program | settings, Wi-Fi, shots, profiles, themes, videos and fonts gone, and nothing puts them back | update with the program-only flash in section 5 (`scripts/flash.sh` does that now); for a full install write the release file |
| Build and flash chained with `;` | once a failed build was followed by an erase: a board with no program | chain with `&&` |
| Two ESP32-S3 boards on USB (a DIY scale, a spare) show the same name, and `/dev/ttyACM0`/`1` swap between plug-ins | flashing the wrong board wipes it | always the full `/dev/serial/by-id/...` path; never let pio pick the port |
| Flashing while a shot runs | the shot dies; outputs are not held while no program runs | check `evt:status` `process.a` is 0 for about 6 s (`/api/status` doesn't show it) |
| Opening the USB serial port | restarts the board | not while brewing |
| Running on a PC's USB power alone | flash and LittleFS reads stall 30–100 s, the watchdog freezes it, it looks like a firmware bug | test on the machine's own power supply |
| A tag or version that isn't `vX.Y.Z` | the built-in GitHub update code parses it at every boot: crash loop, USB port locked (hold BOOT while plugging in to flash again) | tag only `vX.Y.Z`; `auto_firmware_version.py` enforces it |
| A `web/` change without `scripts/build_webui.sh` | the machine keeps serving the old page | always run it before `pio run` |
| Editing `web_ui.bin` by hand, or `web_ui_blob.S` | a stale compiled blob was linked once: blank page | only `embed_webui.py` writes them; it puts the blob's sha256 in `web_ui_blob.S` so the blob is always rebuilt |
| Tailwind 4 scans every file under `web/` that git doesn't ignore | build output or new folders add CSS to the machine's page | keep outputs in `web/.gitignore` (`dist`, `dist-demo`) and the `@source not` lines in `web/src/style.css`; check a normal build gives the same asset names |
| Turning USB logging back on | a log write to an unread USB port blocked the web server task for up to a minute; Improv uses the same port | keep `esp_log_level_set("*", ESP_LOG_NONE)` (`main.cpp`); read `/api/log` instead |
| `PSRAM_MALLOC_THRESHOLD` below 256 | LittleFS read buffers land in PSRAM: slow storage, watchdog trips | keep 256 (`src/display/util/PsramThreshold.h`) |
| Heat-up check (on by default): at ≥90 % heater output, mains present, more than 15 °C below target and no flow, a rise under 5 °C in 60 s stops the heater | error 4, latched until a restart; on a bench without a heater it trips every time | a real trip means no heat reaches the probe: heater power, thermal fuse or thermostat, SSR, or the probe off the boiler. The switch is in Settings › Machine (bench only) |
| Bench without sensors | ADS1115 and PCA9634 errors at boot | expected |
| Improv over USB (the web flasher's Wi-Fi step) | before v2.2.2: the reply waited in the USB send buffer (step skipped), and an unset library callback crashed the board on a wrong password | keep `sendUsbNow()` in `ImprovPlugin.cpp` and the `nullptr` callbacks in `lib/ImprovWiFi` |
| ESP Web Tools asks for Wi-Fi only if Improv answers within 30 s and erase was ticked | users never get the Wi-Fi step | keep the manifest settings; the firmware must answer Improv soon after boot |
| Holding BOOT while installing (GPIO0 is latched until power-off) | the USB restart leaves the board in flash mode, so no Wi-Fi step | fixed in the site's ESP Web Tools (section 7); after an esptool flash with BOOT, unplug and replug |
| `delongezzi.local` (mDNS) doesn't resolve on many PCs | a dead link after setup | Improv reports `http://<IP>/` |
| `mklittlefs` can make images the firmware mounts but can't unpack the machine's own LittleFS | hours lost on flash dumps | read a machine's files through the web API |
| LittleFS is formatted only if the partition's first 8 KB are all 0xFF | none: any other mount error keeps the data | erase the partition to start empty |
| GitHub Pages types a file by its ending | the demo's extensionless videos came as `application/octet-stream`, and the page plays a video only when the type says `video/` | the demo keeps `video.mp4`, `video.webp`, `still.webp` and maps the page's addresses to them |
| The demo under `/<repo>/demo/` instead of a site root | every `/assets`, `/api` and page address breaks | its own `<user>.github.io` repo |
| `/api/settings` and full flash backups contain the Wi-Fi and Home Assistant passwords | leaked credentials | never print, log, commit or publish them |
| A crash dump needs that build's exact `firmware.elf` | an undecodable dump | keep the `.elf` of every build you flash; PlatformIO's gdb needs libpython2.7 (else use esp-coredump and addr2line) |
| Building a release without comparing the machine's storage first | what lives only on the machine is left out without a word: v2.3.0 to v2.3.3 went out without the 8 brew-button effects (`/fx.json`), so 7 themes' brew buttons pointed to nothing | step (0) of New release (section 7) |
| An unknown page address | blank page (a stray `{' '}` inside `<Router>` in `web/src/index.jsx`), also on the machine | known bug, still in v2.3.6 |
| A machine flashed with v2.2.2 or older has no theme fonts | a theme set to one of them shows the default font | reflash v2.2.3 or later, or `python3 scripts/upload_fonts.py <machine address>` (v2.3.0 and later have the fonts in the page itself) |
| Hotspot password `delongezzi` is public, and the web page has no login | anyone nearby, or on the network, can run the machine | change the hotspot password; never forward a port to it |

## 9. Rules the code depends on
- **Boot order** (`main.cpp setup()`): `dlzlog_boot()`, then `gpio_install_isr_service()` (installing
  it later overflowed ESP-IDF's 1 KB ipc1 task: 0 crashes in 20 restarts after the move), then
  `gmController.outputsOff()` (relays off before anything else), then the PSRAM threshold.
- **Watchdog:** 15 s with panic off (`esp_task_wdt_init(15, false)`): a long flash operation heals
  instead of rebooting.
- **Tasks** (core pinning is deliberate; async_tcp must stay on core 0):

  | Task | Core | Priority | Stack |
  |---|---|---|---|
  | loopTask (Arduino) | 1 | 1 | 6144 |
  | Controller::loopLogic | 1 | 3 | min × 6 |
  | GaggiMateController | 1 | 2 | 4096 |
  | async_tcp | 0 | 10 | 6144 |
  | WebBackground (theme and video lists, storage walk, picture cache) | 0 | 1 | 5120 |
  | ShotHistoryPlugin::loop | 0 | 1 | min × 6 |
  | BLEScaleTask | 1 | 1 | 4608 |
  | Settings::loop | any | 1 | 3072 |

  Not in the table: the controller's sensor and pump tasks (`ADSAdc::loop`, `DimmedPump::loop`,
  `DigitalInput::loop` and others: priority 1, any core, min × 4) and two one-shot tasks
  (`settingsRestart`, the history rebuild).
- **Web limits:** at most 8 WebSocket clients (`DEFAULT_MAX_WS_CLIENTS`, the library's ESP32 default); `OPEN_LIMIT` 4 open
  requests, then `503` with `Retry-After: 1`; `HEAVY_LANES` 2 big responses; `HEAVY_STUCK_MS` 5000.
- **Storage walk** (`LittleFS.usedBytes()`, about 5 s): at start, when asked, and every 15 min in
  standby, only on WebBackground.
- **Updates over Wi-Fi stay off:** `req:ota-start` is blocked and the periodic check is commented
  out. No blocking TLS on loopTask.
- **Concurrency:** lock order `ws.clientsLock()` → `wsStatsMutex`; `rxBuffers` only under
  `rxMutex`. A Process is read only under `controller->getProcessLock()`, released before any
  WebSocket send (GM-147). Close clients only with `requestClose()`. On a Wi-Fi drop the server
  keeps running; only `ws.cleanupClients()`.
- **Safety:** ping every 2 s (`PING_INTERVAL`); after 20 s without one (`PING_TIMEOUT_SECONDS`)
  the controller turns heater, pump and valves off. Thermal runaway, sensor fault and the heat-up
  check give error 4, latched until a restart; a link timeout no longer overwrites a latched error 4
  (upstream GaggiMate's guard in `GaggiMateController::handlePingTimeout`, since v2.3.1; before, the
  next ping cleared it and heat commands came back). `MAX_SAFE_TEMP` is 170 °C; the emergency shutdown
  temperature is a setting (Settings › Machine, 150–170 °C, default 160: `SHUTDOWN_TEMP_*` in
  `constants.h`). Steam is capped at 140 °C, hot water at 100 °C and Manual at 130 °C (same file).
- **What the page shows** (since v2.3.1): no warning banner anywhere (the old SafetyNote is gone from
  `web/src/index.jsx`) and the front page doesn't dim during a stop; every menu page has "● Health"
  at the right end of its title row (`web/src/components/HealthLight.jsx`): red for a latched error
  (`err`) or anything in `hf` (section 10), grey with no link or while `hf` is -1, green otherwise; it
  opens Settings › Diagnostics, where the details are. The heat-up check switch only switches that
  check (it hides nothing); it blinks only after a real heat-up trip, is amber while off, and
  "Restart now" appears after switching it off.
- **The temperature freezes after an overheat stop, on purpose** (the owner's choice, 2026-11-28): the
  shown temperature stays at the trip value until a restart, because `Max31865Thermocouple::loop`
  returns before reading the probe once the limit is passed (the heater stays off; upstream GaggiMate's
  code is the same). Keep it that way, don't "fix" it: the frozen reading sends the user to Settings ›
  Diagnostics to deal with the stop instead of watching the number. To see it without a real
  overheat, use the bench build (`tools/bench`): its Diagnostics button puts the simulated boiler over the
  shutdown temperature, and `overheat.mjs` runs that test.
- **Error codes** (`lib/NanoPbComm/src/GaggiMateComm.h`): 0 none, 1 send, 2 receive, 3 protocol,
  4 runaway (heater stopped for safety), 5 timeout (not latched), 6 autotune timeout (PID kept).
  Settings › Diagnostics shows them in words (since v2.3.3, `errorWords()` in
  `web/src/pages/Settings/tabs/DiagnosticsTab.jsx`). Error 4 doesn't carry its cause, so the page names
  it from what the board reports, read once per stop: the heat-up check's trip (`heatUpTrip` in
  `/api/settings`), a probe that reads nothing (`max31865.present` false in `/api/diagnostics`), or a
  reading at or above the shutdown temperature ("Overheat"; the frozen reading above keeps it there);
  anything else is "Heater stopped for safety".
- **"Default = …" lines** (Settings › Machine, since v2.3.3): written in the page (`defaultText` in
  `MachineTab.jsx`, drawn by `web/src/components/SettingsFormField.jsx`), not read from the firmware:
  when a default in `Settings.h` or `constants.h` changes, change its line too. Steam Pump Assist shows
  0.4 ml/s with a pressure sensor and 4 % without (the same stored 4; the field divides by 10).
  A field can add a recommendation in green capitals on the same row (`noteText`, since v2.3.6):
  "Default = 0 · RECOMMENDED: 1 · STEADIER SHOT TEMPERATURE" on Kf, the pump values below on Pump Flow
  Coefficients. Kept to one row on purpose: on a phone it may wrap.
- **Weight stop counts from the shot's own tare** (`BrewProcess::updateVolume`, `ManualProcess::updateVolume`):
  the first reading of a shot is its zero, and a jump to about 0 (within 1.5 g) by more than 2 g in the first
  3 s re-zeroes, because that is the machine's start tare landing late (it's an unacknowledged Bluetooth
  write). Up to v2.3.5 only a drop to 0 counted, so a scale below zero at the start (the cup emptied after
  its last tare) counted the tare's jump up to 0 as coffee and stopped early by that much: on the machine,
  2026-11-30, the old code stopped a 20 g shot after 0.3 s counting 18.6 g; fixed, it ended at 21.3 g, and
  Manual's STOP AT at 20.3 g. Upstream GaggiMate has no zero point at all (`currentVolume = volume`), so it
  never had this, but a late tare there counts the old cup as coffee instead. A tare by hand right before
  the shot avoids both.
- **The scale and Standby:** in Standby the machine lets go of the scale and stops searching
  (`BLEScalePlugin`: `active` follows the mode), so a scale connects only in another mode. A restart starts
  in the Startup Mode setting (Settings › General, `startupMode`, Standby by default); from Standby the scale
  connects once the machine leaves it.
- **A scale lost mid-shot:** a profile with a Weight step (one that stops by weight) stops the whole shot 5 s
  after the scale's last reading (`SCALE_LOST_MS` in `BrewProcess.h`, counted from the last reading, whether
  the Bluetooth link has dropped yet or not), with the reason "scale"; in a profile with only Time or
  Whichever-first steps the weight stop switches off and the steps go on by their times. A Weight step whose
  weight doesn't rise 1 g in 15 s of pumping (no cup, a stuck reading) stops the shot with the reason
  "norise" (`NO_RISE_MS`). Manual's STOP AT counts its 5 s from the disconnect instead (`ManualProcess.h`: a
  connected scale may stay quiet, some only send changes). Tested 2026-11-30 by rebooting a WeighMyBru (its
  `/api/reboot`) during a weight-only shot: last reading at about 9 s, link dropped at about 12 s, the shot
  stopped at about 14 s with the reason "scale", and the scale reconnected by itself 1.5 s later.
- **Pump Flow Coefficients for DeLonghi ECP, EC and Stilosa: 6.5, 1.1** (since v2.3.6, in green on the
  field's Default row; the built-in default stays upstream's 10.205, 5.521). The two numbers are the pump's
  flow in ml/s at 1 bar and at 9 bar, the ends of a straight line (`PressureController::setPumpFlowCoeff` in
  `lib/NayrodPID`). Measured 2026-11-30 on an ECP3220 only: free flow with the portafilter out, 2.88 g/s at
  6.35 bar (the brew valve's opening pressure; with the machine switched to stock, the same pump gave 2.93 g/s
  at 6.34 bar), and 2.3 g/s at 7.2 bar in a shot; 6.5, 1.1 is the line through those two points, rounded.
  Tested alternately against
  the defaults: a 2 ml/s flow target gave 2.12 and 2.23 g/s in the cup (defaults: 0.94 and 0.92), and 4 bar held
  3.9-4.1 (defaults 3.7-4.7); a hot shot's temperature drop was the same (the heater runs near full power in a
  shot). The owner says these machines share the same pump. The Pump Flow Calibration's "Not recommended" note
  was removed at the same time.
- **FLOW on the front page** (since v2.3.5): the three FLOW displays (`PanelScreen.jsx`, `ManualScreen.jsx`,
  `ManualCard.jsx`) show the status' `pf`. The pump model's puck flow (`PressureController::getCoffeeFlowRate`)
  stays 0 in profile shots on these machines (bench, 2026-11-29: 0.00 for a whole 9 bar shot while the pump
  moved 4.4 ml/s; why it never starts isn't proven), so with a scale (`isVolumetricAvailable()`)
  `WebUIPlugin.cpp` sends `BrewProcess::getFlowRate()` in profile shots (not flushes): the scale's live g/s,
  never below 0, then the shot's average, as Manual mode does. Without a scale (`bc` false) the page shows
  "--", like WEIGHT. Saved shots still store the puck flow.
- **Formats:** `PROTOCOL_VERSION` 3 (`lib/NanoPbComm/src/Protocol.h`); `SHOT_LOG_VERSION` 5 and
  `SHOT_INDEX_VERSION` 1, layouts byte-exact. Modes: 0 standby, 1 brew, 2 steam, 3 water,
  4 grind, 5 manual.

## 10. Protocol reference
**`evt:status`**, every 500 ms to each open `/ws` client. The web app reads these keys, so renaming
one breaks it: `tp ct tt pr fl pt m sw wk nw mp mw wm p puid cp cd gp tw bta bt btd br led gtd gtv gt
gact wl tof rssi lat pw hp err hf bw cw bc sbat` (`br` counts brews refused because a weight-only profile has
no scale; `sbat` is the scale's battery, when it reports one; `hf`, since v2.3.1, the Health light's
bits from `dlzHealthFaults()` in `WebUIPlugin.cpp`: 1 temperature probe faulty or missing, 2 pressure
sensor not answering (after 5 missed checks in a row; the checks run every 5 s, the pressure one is a
live I2C probe), 4 controller error (a safety stop, or a link timeout while it lasts); -1 for the first
15 s after a start, while the controller half is still starting). `process` (`a s l e tt pt pp k pi r`, plus
top-level `pkr pf tf`) appears when there is a current or last process (`k` what runs: `shot`, `flush`,
`steam`, `water`; `pi` the step number; `r` why a weight-stopped shot ended: `scale` or `norise`):
- brew: `s` is `brew` or `infusion`, `l` the phase name or `Finished`;
- manual: `s:"manual"`, `pf` is the scale's flow when a scale is connected;
- grind: `s:"grind"`;
- steam and water: only `a`.

**WebSocket commands** (JSON with `tp`; answers are `res:*` with the same `rid`):
| Send | Result |
|---|---|
| `req:process:activate` / `req:process:deactivate` | start / stop; after a stop in manual mode the finished shot stays on screen |
| `req:change-mode` `{mode}` | stop, clear, set the mode |
| `req:tare` | refused while a shot runs; otherwise tares the scale and clears the finished shot |
| `req:manual-pressure` `{pressure}` | applied live during a manual shot |
| `req:manual-weight` `{weight}` | read when the process starts (0 = off) |
| `req:theme` `{holidayMode, keepTheme, randomTheme, plainPage, pickDay}` | saved (`pickDay`, a theme picked by hand winning over Random until midnight, only in memory); every page gets `evt:changed` |
| `req:history:rebuild` | answers "Rebuild started" at once, then `evt:history-rebuild-progress` |
| `req:ota-start` | blocked |
| unknown `tp` or bad JSON | ignored |

**HTTP:**
| Request | Result |
|---|---|
| `GET /` and page addresses | the embedded gzip page |
| `GET /api/status` | mode and temperatures only (no `process`: use the WebSocket for "shot running") |
| `GET /api/settings` | all settings, **including passwords** |
| `GET /api/log`, `/api/log?prev=1..3` | permanent log of this run and the three before |
| `GET /api/core-dump` | the last crash dump |
| tagged picture with a matching `If-None-Match` | `304` |
| `/generate_204`, `/hotspot-detect.html`, `/ncsi.txt`, `/canonical.html`, `/redirect` | captive-portal redirect to `http://4.4.4.1/` |
| `/connecttest.txt` (Windows 11 workaround), `/success.txt` (Firefox) | redirect to `http://logout.net` / `200` |

## 11. Debugging
- **Test tools** (the bench build, the fake scale, the test scripts and the release checks): see
  `tools/bench/README.md`.
- **Debug log** (Settings › Diagnostics): ON keeps everything for 24 h of running time (it survives restarts),
  then turns itself off; OFF keeps nothing extra. Firmware lines go through `dlzDebugLine()`
  (`src/display/core/debugLog.h`), page lines through `web/src/utils/pageLog.js`; `/api/debug-log` gives the
  newest 500 lines (the pages send theirs there too) and a POST to `/api/debug-log-set` with `until` switches
  it (0 = off). The rule: OFF = minimal, ON = everything; never add a log line that runs with the switch OFF.
- The USB console is silent on purpose (Improv uses it). Use `/api/log` (and `?prev=1..3`) and
  Settings › Diagnostics.
- A boot line shows the reset reason, `prevRun` and the stored coredump size; `firmware built
  <time>` tells which build is running.
- Crash: download `/api/core-dump`, then `python3 scripts/analyze_coredump.py <dump> <firmware.elf>`
  with the exact `.elf` of that build.

## 12. Open items
- Unknown page addresses give a blank page (section 8).
- The header comment of `scripts/build_webui.sh` is outdated: LittleFS holds more than `/p` and `/h` now.
- Known in v2.3.0 and still in v2.3.6, not fixed (the owner's call; found with a spare-board test bench
  on 2026-11-27):
  - A download is cut when the browser hasn't acknowledged data for 5 s (`CONFIG_ASYNC_TCP_MAX_ACK_TIME=5000`
    in `platformio.ini`, the same as upstream GaggiMate and the library's default; one lost Wi-Fi packet
    and a slow resend). Rare, on fresh downloads only: a broken picture or list. When it cuts an app file
    that another part imports, `web/src/utils/loadFile.js` retries the importing file, not the cut one, so
    that part stays missing until a reload.
  - No origin checks: any page open in a browser on the home network can send WebSocket commands
    (modes, start, flush), plain form posts (all saves) and `GET /api/test/pump|heater` or
    `/api/waterlevel?calibrate=`. Upstream checks no origins either; the `/api/test` calls are DeLongezzi's.
  - Shot ids are used as file names unchecked (`ShotHistoryPlugin` notes, delete, rename): an id with
    `../` reaches `.json`/`.slog` files outside `/h`.
  - The PID box takes any text: non-numbers read as 0 and the heater stays off without an error.
  - A browser that never collapsed the menu opens every page with it open, also on phones (no stored value
    means "open").

## 13. Parts: how the code drives each one and how to change it
- **Board and pins:** one ESP32-S3 N16R8 with GaggiMate's "Pro Lego Build" pin table, `GM_PRO_LEGO` in
  `lib/GaggiMateController/src/ControllerConfig.h`: heater SSR 14, pump dimmer 21 and its zero-cross input 9,
  MAX31865 SCK 6 / CS 8 / MISO 4 / MOSI 5, pressure I2C (ADS1115 through the TXS0102) SCL 41 / SDA 42. The
  valve (10) and alt (47) relays, the brew and steam button inputs (38, 48) and the 4-pin port (44, 43) are
  upstream's: `GaggiMateController::setup()` creates them whether or not anything is wired. To move a pin,
  change it in that table and rebuild; `outputsOff()` drives the heater and pump pins off first at boot, so
  add any new output there. The same table's `capabilites`: `dimming` (a dimmer pump, `DimmedPump`; false
  means an on/off `SimplePump`) and `pressure` (ADS1115 and `PressureSensor`); the heater feedforward needs both.
- **Stock switch:** the 9-pin toggle (parts list) only changes the machine's wiring between stock and
  DeLongezzi; the code has no input for it, so the board can't tell its position. In stock mode the board
  keeps running and reading its sensors (2026-11-30: it read 6.34 bar in a stock-mode pump test while its own
  pump output was 0 %).
- **Temperature probe:** `Max31865Thermocouple` (`lib/GaggiMateController/src/peripherals/`), always created
  in `GaggiMateController::setup()`. Fixed in the code, no setting: PT1000 (`MAX31865_RTD_NOMINAL` 1000), the
  4.3 kΩ reference resistor (`MAX31865_REF_RESISTOR` 4300) in `Max31865Thermocouple.h`, and 3-wire
  (`begin(MAX31865_3WIRE)` in the `.cpp`). It gets the shutdown temperature from Settings (`setMaxSafeTemp`,
  #228), its error callback is `thermalRunawayShutdown()` (error 4, section 9), and Diagnostics shows its RTD
  value and fault (`getLastRtd`, `getLastFault`). A PT100 probe: `MAX31865_RTD_NOMINAL` 100 and the board's
  reference resistor (430 Ω on PT100 boards); 2- or 4-wire: the `begin()` argument. A MAX31855 (K-type
  thermocouple): upstream's `Max31855Thermocouple` is in the repo, unused, on the same three pins (CS, MISO,
  SCK). To use it, create it instead (`GaggiMateController.cpp`; the member is typed `Max31865Thermocouple *`
  in `GaggiMateController.h`), give it the Settings shutdown temperature (it only has the fixed
  `MAX_SAFE_TEMP`, 170 °C), adapt Diagnostics (RTD and fault are MAX31865-only), then bench-test the safety
  stops (probe unplugged, overheat) before it goes on a machine. An NTC driver (`NtcThermistor`) is there
  too, also unused.
- **Pressure sensor:** `ADSAdc` reads an ADS1115 (I2C address 0x48 on `Wire1`, the table's pressure pins;
  gain ±6.144 V, channel 0, every 30 ms; `ADSAdc.cpp`). The ADS1115 runs on 5 V and its I2C goes through the
  TXS0102 to the board's 3.3 V. `PressureSensor` turns the voltage into bar, 0.5 V = 0 bar to 4.5 V = the
  rating, smoothed by a Kalman filter (`PressureSensor.h`) and kept within 0 to the rating. The rating is a
  setting: Settings › Machine › Pressure Sensor Rating (`pressureScaling`, default 16 bar for a 1.6 MPa sensor;
  1 to 50 accepted). The pump's pressure and flow control read this sensor, so a wrong rating makes every
  pressure wrong. The Health light turns red after 5 missed ADS1115 checks (section 10). Another range (12 or
  20 bar): only the setting. Another voltage span (0-5 V, or a 3.3 V sensor): the floor and ceiling arguments
  of `new PressureSensor(...)` in `GaggiMateController::setup()` (defaults 0.5 and 4.5 V). An ADS1115 at
  another address (its ADDR pin): `0x48` in `ADSAdc.cpp`.
- **Pump and dimmer:** `DimmedPump` drives the AC dimmer module by pulse skipping (the PSM library from
  `platformio.ini`): each mains half-wave goes through or is skipped, 0-100 %, decided in the zero-cross
  interrupt (dimmer on pin 21, zero-cross on pin 9, falling edge). Its task (every 30 ms) reads the raw
  pressure and runs `PressureController` (`lib/NayrodPID`) in the mode the running step asks for: power,
  pressure (with a flow limit) or flow (with a pressure limit). Flow comes from the pump model, the Pump Flow
  Coefficients setting (`pumpModelCoeffs`): two numbers are the flow at 1 and 9 bar (a straight line, section
  9), four are a polynomial; a broken value is rejected and the model before it kept. Another vibration
  pump: measure it and set the two numbers (section 9 shows how this one was measured). A pump without a
  dimmer (a relay or SSR only): `dimming` false in the board table gives `SimplePump`, on and off over a 5 s
  window (1 s with `ssrPump`), with no pressure or flow control.
- **Heater and SSR:** `Heater` (`Heater.cpp`, its task every 10 ms) switches the SSR on pin 14 as slow PWM:
  the PID's output, 0 to 1000, is the milliseconds on in each 1 s window, and the PID (`SimplePID`) runs once
  per window (`TUNER_OUTPUT_SPAN`). The heater stays off while the probe reports an error or the target is 0.
  Settings: PID Values (`pid`: Kp, Ki, Kd and Kf; default `DEFAULT_PID`) with the Thermal Feedforward Gain
  as Kf (section 6); a target jump of 10 °C or more starts the PID fresh (#224). The autotune (Settings ›
  Calibration, 125 °C limit `MAX_AUTOTUNE_TEMP`) sets Kp, Ki, Kd and Kf = 1000 ÷ the Heater Wattage field. The
  heat-up check (`heatUpCheck`, on by default, section 8) runs only with mains present (next entry) and on a
  trip calls `thermalRunawayShutdown()` (error 4); the over-temperature stop is the probe's (above). Another
  heater: set Heater Wattage, then run the autotune. Another SSR: any that switches from the board's 3.3 V
  (the code only drives the pin high or low, and `outputsOff()` holds it low at boot).
- **Mains sensing (zero-cross):** the dimmer module's zero-cross output on pin 9 fires the PSM interrupt at
  every mains zero cross, and `onPSMInterrupt()` in `DimmedPump.cpp` counts them (`g_psmZeroCrossCount`).
  Three things use it: the pump (the PSM switches only inside that interrupt, so without zero-cross pulses the
  pump doesn't run), the heater's heat-up check (mains present = 90 to 130 counts a second, 50 and 60 Hz; on
  USB power alone it never trips) and Diagnostics (`pumpZeroCross`, and the cycles a second measured at boot).
  Another dimmer must give a zero-cross pulse with a falling edge on pin 9 (`FALLING` in the PSM setup in
  `DimmedPump.cpp`).
- **Water level:** `WaterLevelPlugin` (`src/display/plugins/`) reads the copper strips as a touch sensor on
  GPIO12 (`TOUCH_PIN` in the `.cpp`) every 250 ms, smooths it (EMA 0.15)
  and maps the raw count between the two calibration points (`waterLevelEmpty` and `waterLevelFull`, keys
  `wle` and `wlf`, set from Settings › Dashboard through `/api/waterlevel?calibrate=`) to 0-100 % (status key
  `wl`; under 15 % counts as low, -1 means not calibrated). Strips moved or re-taped: calibrate again. Another
  pin: `TOUCH_PIN`, one of the ESP32-S3's touch pins (GPIO 1 to 14) that nothing else uses. Another kind of
  sensor (a float switch, a distance sensor): write its level into `percent` in `WaterLevelPlugin::loop()`;
  the page needs nothing new.
- **Scale:** `BLEScalePlugin` (`src/display/plugins/`, its own task `BLEScaleTask`) searches in bursts outside
  Standby (section 9), connects the saved scale (`savedScale`, its Bluetooth address, set when you pick one in
  Settings › Bluetooth), tares it at the shot start, and hands each reading (checked for sense, ignored in
  Standby) to `Controller::onVolumetricMeasurement`, which feeds the running shot's weight stop and the WEIGHT
  and FLOW numbers. The drivers are in `lib/esp-arduino-ble-scales/src/scales/` (Acaia, Bookoo, Decent,
  DiFluid, Eclair, Eureka, Felicita, Timemore, Timemore Dot, Varia, myscale, WeighMyBru), except the
  WeighMyBru one with timer control (`src/display/plugins/WeighMyBruTimerScales.*`); each registers a filter
  that recognizes its scales, with one `apply()` line in `BLEScalePlugin::setup()`. A new scale: a driver like
  the others plus its `apply()` line. The owner's rule: no driver is changed without the owner's approval, and
  scale fixes go in the shared code (`BLEScalePlugin`, the processes) so they work for every scale. The BT
  standby switch (Settings › Bluetooth, `btStandby`, off by default) sets the radio-sharing standby state while
  a connected scale is idle, never during a shot; it's untested with most scales.

## 14. DeLongezzi's own features (not in GaggiMate)
Where each one lives; GaggiMate's own features aren't covered here.
- **Themes** (Settings › Themes): a picture theme is a folder on the machine, `/ct/<id>/` (`meta.json`,
  `page.webp`, `thumb.webp` and a cache `tag`), served at `/custom/<id>/...`; a brew-button video is
  `/vid/<id>/` (`name`, `still`, `video`); the brew-button effects are one file, `/fx.json` (saved through
  `.tmp` and `.old` copies). Routes: `/api/custom-themes`, `/api/custom-theme-file`, `-meta` and `-delete`;
  `/api/videos`, `/api/video-file`, `-name`, `-loop` and `-delete`; `/api/effects`. Page code in
  `web/src/utils/`: `customThemes.js`, `panelTheme.js` (which theme shows: the picked one, Random or a
  holiday; the `req:theme` keys in section 10), `brewVideos.js`, `brewEffects.js`; the editor, with the theme
  backup and restore, is `web/src/pages/Settings/tabs/CustomThemes.jsx`. The release's copies are
  `storage/ct`, `storage/vid` and `storage/fx.json` (section 6); the theme fonts are in `web/src/assets/fonts`.
- **Holiday packs:** made with `tools/holiday-packs`, kept in `web/holidays/<id>/`, sent to `/hol/<id>/` by
  `scripts/upload_holidays.py` (`/api/holiday-file`, `/api/holiday-clear`) and served at
  `/holidays/<id>/<file>`; an upload always leaves 1 MB free.
- **Splash and logo** (Settings › General): `/splash.img` and `/logo.img`, through `/api/splash` and
  `/api/logo` (each with `-reset`); without one the page shows its built-in `/splash.webp` and `/logo.svg`.
  The `/api/brewbutton*` routes are still in the firmware, but today's page doesn't use them.
- **Settings file and backups:** Settings › Export and Import (`/api/settings-export`, `/api/settings-import`;
  `Settings::exportAll` and `importAll`) save and restore every setting by its storage key, including the
  Wi-Fi, hotspot and Home Assistant passwords; the import skips only the shot counter (`hi`) and the one-time
  portal switch (`bap`), then restarts. Settings › System: the full backup (`/api/backup/full`) is the whole
  chip, an exact clone with the Wi-Fi password (refused while a shot runs); the factory file
  (`/api/backup/factory`) is a new board's image: bootloader, partition table, blank settings and the
  program, no storage. Both are written at 0x0 over USB. It holds no Wi-Fi details (`constants.h` has
  none).
- **Setup portal:** while the machine is on its hotspot (`http://4.4.4.1/`) it serves one small Wi-Fi page
  (`src/display/plugins/MiniWifiPage.h`) instead of the full app: the home Wi-Fi name and password only,
  saved through `/api/settings`, then it restarts onto the router. `/api/portal` gives the page the mode:
  `setup` (no Wi-Fi saved), `forced` (switched on with the Setup Portal button), `fallback` (the router
  couldn't be joined) or `normal`; a POST switches the portal on or off and restarts.
