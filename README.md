<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png">
  <img src="docs/logo-light.png" alt="DeLongezzi" width="468">
</picture>

**Try it** [![LIVE](docs/live.svg)](https://centurius222.github.io/)**, no machine needed:** https://centurius222.github.io/ (the firmware's real interface with a simulated machine in your browser; nothing is saved).

<h2></h2>

## Why DeLongezzi <sub><sup><sub>YOUR MACHINE YOUR WAY</sub></sup></sub>
- **Machine functionality untouched:** brew and steam as usual, or flip one switch for DeLongezzi.
- **Headless, one board, no screen to wire:** a single ESP32-S3 N16R8; use a phone, a tablet or a PC.
- **PT1000A probe:** Class A accuracy instead of a thermocouple, and no more grounding headaches.
- **Manual mode:** big, clear readouts, one-tap start/stop, and pressure you can steer mid-shot.
- 🔥 **HOT** **Themes:** holiday looks or your own designs; hold the top-left corner to switch.
- **Make it yours:** your own brew-button picture or MP4 video, splash screen and logo.
- **Shots to profiles:** pulled a great manual shot? Save it from your history as a profile.
- **Original GaggiMate pages:** profiles, brewing and the rest, all still there and working as before.
- **Water level:** based on capacitive sensing through the tank wall, two copper strips; no float.
- **Diagnostics tab:** see every sensor live and spot a problem at a glance.
- **Easy install:** WEB FLASHER or one .bin file.
- **Easy to extend:** Built-in [AI handover](docs/HANDOVER.md)—just point your coding assistant at the repo.
- **…and much more:** too many features to list here; try it [![LIVE](docs/live.svg)](https://centurius222.github.io/) and see them all.

Based on [GaggiMate](https://github.com/jniebuhr/gaggimate) by Caffinnova S.r.l.
DeLongezzi is not made or endorsed by GaggiMate.

<p align="center">
  <img src="docs/gaggimate_1.jpg" alt="DeLongezzi on a DeLonghi" width="272">&nbsp; <img src="docs/gaggimate_2.jpg" alt="The theme picker" width="272">&nbsp; <img src="docs/gaggimate_3.jpg" alt="Neo theme" width="272">
</p>

**Test drive, no machine needed:** try it [![LIVE](docs/live.svg)](https://centurius222.github.io/) in your browser at https://centurius222.github.io/, or [flash a bare N16R8 board](https://centurius222.github.io/DeLongezzi/flasher/) and explore it from your phone, tablet or PC.
[<img src="docs/no-sensors.svg" align="absbottom" alt="With no sensors attached the Health light turns red; everything else works.">](https://centurius222.github.io/DeLongezzi/flasher/)

<br>

<h2></h2>

## Requirements
- **Machine:** DeLonghi ECP, EC and Stilosa ([which model?](docs/machines.md)); tested on an ECP3220, adapts to others.
- **Single board target:** ESP32-S3 N16R8 (16 MB flash, 8 MB PSRAM)—or have your coding assistant adapt the build for another board.
- **2.4 GHz Wi-Fi:** needs a 2.4 GHz capable router; the ESP32-S3 can't connect to 5 GHz.
- **A screen:** tablet, phone or PC.
- **Browser:** Chrome (using other browsers might not work).
- **To install:** a computer with Chrome, and a USB data cable (charge-only cables don't work).

<h2></h2>

## Bill of Materials
<a href="docs/BOM.md"><img src="docs/bom-banner.jpg" alt="De'Longezzi bill of materials: open the parts list"></a>

Everything this build uses, 28 parts with pictures and shop links (not affiliate links): **[parts list](docs/BOM.md)**.

> [!TIP]
> **Different parts?** Another probe, pressure sensor or board: point your coding assistant at this repo and ask it to adapt the firmware and wiring diagrams for your parts.


<h2></h2>

## Plumbing
<a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/plumbing.jpg"><img src="docs/plumbing.jpg" width="340" alt="Plumbing: pump and pressure sensor joined to the boiler with a PY4 Y connector; PT1000A probe in the boiler with one copper washer outside and the serrated flange nut inside"></a>&nbsp; <a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/plumbing-1.jpg"><img src="docs/plumbing-1.jpg" width="152" alt="Pressure sensor held by a 3D-printed clip"></a>&nbsp; <a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/plumbing-2.jpg"><img src="docs/plumbing-2.jpg" width="152" alt="PY4 Y connector and tubes next to the boiler"></a>&nbsp; <a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/plumbing-3.jpg"><img src="docs/plumbing-3.jpg" width="152" alt="PT1000A probe in the boiler top with its copper washer"></a>

**Step 1. Open the machine:** [DeLonghi teardown video](https://www.youtube.com/watch?v=paImrXJvxlg) (Tom's Coffee Corner).

**Step 2. Plumb it:** follow the diagram and the photos above.

**Step 3 (optional), for true low-flow pre-infusion:** these machines have a spring-loaded valve that stays closed<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;until about 4–6 bar, depending on the machine. For real low-flow pre-infusion, that spring has<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;to be modified; find more info in the [GaggiMate Discord](https://delta2.eu/discord).

**Step 4 (optional), steadier temperature:** some builders add a small steel plate inside the boiler, so the cold<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;water coming in doesn't flow straight into the center outlet tube; find more info in the<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[GaggiMate Discord](https://delta2.eu/discord).

> [!TIP]
> **Stuck?** Drop a question in the [Discord](https://delta2.eu/discord), or point your favorite AI coding assistant at this repo.


<h2></h2>

## Wiring
<a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/wiring-high-voltage.png"><img src="docs/wiring-high-voltage.png" width="287" alt="De'Longezzi wiring, high-voltage side"></a>&nbsp; <a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/wiring-low-voltage.png"><img src="docs/wiring-low-voltage.png" width="287" alt="De'Longezzi wiring, low-voltage side"></a>&nbsp; <a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/wiring-7.jpg"><img src="docs/wiring-7.jpg" width="152" alt="All done"></a>

<a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/wiring-1.jpg"><img src="docs/wiring-1.jpg" width="132" alt="The ON-OFF-ON switch, wired"></a>&nbsp; <a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/wiring-2.jpg"><img src="docs/wiring-2.jpg" width="132" alt="The switch position, inside"></a>&nbsp; <a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/wiring-3.jpg"><img src="docs/wiring-3.jpg" width="132" alt="The switch position, from the front"></a>&nbsp; <a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/wiring-4.jpg"><img src="docs/wiring-4.jpg" width="132" alt="The finished wiring inside, from above"></a>&nbsp; <a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/wiring-5.jpg"><img src="docs/wiring-5.jpg" width="132" alt="The water-level sensor plug (wires to the copper strips)"></a>&nbsp; <a href="https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/wiring-6.jpg"><img src="docs/wiring-6.jpg" width="132" alt="The water-level sensor: two copper strips on the outside of the tank"></a>

**Step 1. Install the 9-pin switch first:** in stock mode it works as before.

**Step 2. After the switch is wired you can keep brewing:** stock mode works as normal, so add the electronics at<br>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;your own pace.

- **MAX31865 tweak (required) for the PT1000A:** swap a resistor, 2 solder bridges, cut a trace ([guide](docs/max31865.md)).
- **Original wiring:** [stock ECP wiring in all four switch positions](https://raw.githubusercontent.com/centurius222/DeLongezzi/main/docs/stock-wiring.png).

> [!TIP]
> **BONUS: Customizing diagrams** — point your coding assistant at [tools/diagrams](tools/diagrams/README.md) in this repo to adapt them for your machine.


> [!TIP]
> **Stuck?** Drop a question in the [Discord](https://delta2.eu/discord), or point your favorite AI coding assistant at this repo.


<h2></h2>

## Flash the firmware
1. **Easiest:** the ⚡ <a href="https://centurius222.github.io/DeLongezzi/flasher/"><sub><img src="docs/web-flasher-button.png" alt="WEB FLASHER" height="16"></sub></a>, nothing to install
   (Chrome on a computer, USB data cable). Plug the cable into the board's **USB** socket, not COM/UART: the Wi-Fi question
   after flashing only comes through USB. When flashing, pick the port named USB JTAG/serial debug unit; if no port shows up,
   hold BOOT while you plug it in, then let go. If it asks to **Erase device**, either answer works (the file replaces
   everything anyway). Flashing takes a few minutes (16 MB file).
2. **Or by hand:** download `delongezzi-v2.3.6.bin` from [Releases](https://github.com/centurius222/DeLongezzi/releases/latest)
   and write it with [esptool](https://github.com/espressif/esptool) (needs Python 3; install it as its
   [installation page](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/installation.html) says, usually
   `pip install esptool`). Open a terminal in the folder with the file and run:
   ```sh
   esptool.py --chip esp32s3 erase_flash
   esptool.py --chip esp32s3 write_flash 0x0 delongezzi-v2.3.6.bin
   ```
   With more than one ESP32 on USB, unplug the others, or add `--port <port>` after `--chip esp32s3` in both lines (the port
   that appears when you plug the board in: `COM5` style on Windows, `/dev/ttyACM0` on Linux, `/dev/cu.usbmodem…` on macOS).
   If esptool can't connect, hold BOOT while you plug the board in, then let go, and run it again.
3. **Or build it yourself:** see [Build from source](#build-from-source) below (it makes the full 16 MB file). Write it
   with the two esptool lines in step 2, run in the repo folder, with your file's name (`delongezzi-<version>.bin`). On
   Windows (WSL), copy the file to Windows first (e.g. `cp delongezzi-*.bin /mnt/c/Users/<you>/Downloads/`) and run them
   there: WSL can't see the board's USB port without extra setup.

The file holds the firmware, 66 custom themes, 13 brew-button videos and pictures, 8 brew-button effects, 6 profiles and the bean list,
with no Wi-Fi details or passwords in it. Writing it replaces everything on the board
(settings, shots, profiles, themes, videos). The SHA-256 is in the release notes, to check your download; a file you
build yourself gets a different one (why: see [Build from source](#build-from-source)).

<h2></h2>

## First start (Wi-Fi)
1. The [Web Flasher](https://centurius222.github.io/DeLongezzi/flasher/) asks for your Wi-Fi: enter it, then press **Visit Device** (if it doesn't load, wait a few seconds and reload) to open the web UI and bookmark its address.
2. Flashed with esptool, or skipped the question? Plug the board's **USB** port (not COM/UART) in and press **Change Wi-Fi** on the
   [Web Flasher](https://centurius222.github.io/DeLongezzi/flasher/).
3. With the board in the machine: run the water and PID calibration under Settings › Calibration (set Heater Wattage
   to your machine's label value).
4. Problems? See [Having trouble?](https://centurius222.github.io/DeLongezzi/flasher/#trouble) on the flasher page
   (hotspot, phones, lost address).

<h2></h2>

## Optional extras
- **Theme backup:** [delongezzi-themes-v2.3.6.json](https://github.com/centurius222/DeLongezzi/releases/download/v2.3.6/delongezzi-themes-v2.3.6.json) holds the same 66 themes and the 8 brew-button effects. Restore it under
  Settings › Themes › Custom Themes › Restore themes. Videos are not included; if you want
  the videos, reflash the full 16 MB file.
- **Too many?** Delete the themes and brew-button videos you don't want under Settings › Themes
  (Custom Themes, Pictures).

<h2></h2>

## Build from source
- **Get the source:** `git clone --branch v2.3.6 https://github.com/centurius222/DeLongezzi.git`, then `cd DeLongezzi`;
  run every command below in that folder.
- [PlatformIO](https://platformio.org) Core, with the `pio` command working in your terminal (check with `pio --version`;
  see PlatformIO's [Install Shell Commands](https://docs.platformio.org/en/latest/core/installation/shell-commands.html)):
  `pio run` builds `delongezzi-single`; `pio run -t upload`
  flashes the program only (keeps the data). Only `delongezzi-single` is for this board (a single
  ESP32-S3 N16R8 wired like GaggiMate's Pro Lego build); none of GaggiMate's boards run this build, and the
  other envs are theirs, its building blocks and tests. With more than one ESP32 on USB, add
  `--upload-port <port>`.
- **Don't use PlatformIO's "Upload Filesystem Image"** (`-t uploadfs`): it replaces the whole storage
  (themes, videos, the bean list, your own profiles and shots) with only the 6 starter profiles. On a blank board, flash
  the release file once first; `pio run -t upload` then updates the program on top.
- **The full 16 MB file:** `bash scripts/build_release.sh` (on Windows use WSL) builds it the same way as the release: the program
  plus the storage (themes, videos, brew-button effects and the bean list in `storage/`, profiles in `data/p`); the fonts are in the page itself.
- **Your file vs. the release:** built at the release's tag, the first 4,259,840 bytes (bootloader, partition table,
  program) match the release byte for byte; the storage after them holds the same files, but mklittlefs stores a few
  folder times from the moment of your build, so the whole file's SHA-256 differs. Check: `cmp -n 4259840 <yours> <release>`.
- The web page is committed ready-built in `src/display/webassets/`. After changing `web/`, run
  `scripts/build_webui.sh` (bash, Node 20.19+ or 22.12+ with npm, gzip and python3; on Windows use WSL); the next `pio run` builds the new page in (the page's
  checksum is written into `web_ui_blob.S`). Commit the rebuilt page with your `web/` change: `scripts/build_release.sh`
  stops if `web/` was committed after the page.
- Libraries are pinned to exact versions. NimBLE-Arduino 1.4.3 is kept in `lib/NimBLE-Arduino` with
  3 memory settings changed (listed at the top of its `nimconfig.h`), and Improv WiFi Library 0.0.4 in
  `lib/ImprovWiFi` with 2 fixes (it dropped the command that came right after a successful one,
  and a packet over 128 bytes overran its buffer). Also kept and changed in `lib/`: ESPAsyncWebServer 3.9.1
  (thread-safe WebSocket client list, whole-frame sends, file buffers in fast memory, no doubled reply pieces on a busy network),
  esp-arduino-ble-scales v1.0.2 (a lock against a crash; the Dot and Bookoo drivers are the library's v1.0.7 ones,
  the version GaggiMate uses, unchanged) and `lib/WiFi` (a private copy of Arduino's Wi-Fi
  library with changed buffer settings). Each change is commented where it is.
- The firmware version comes from the git tag: a build at tag `vX.Y.Z` shows that version, any
  other build shows none. A source zip has no git, so for a release build clone the tag:
  `git clone --branch vX.Y.Z https://github.com/centurius222/DeLongezzi.git`.

<h2></h2>

## Disclaimer
By proceeding with this project, you acknowledge and agree that you perform these modifications at your own risk. The author of this guide assumes no liability for any damage to your equipment, property, or injury to yourself or others. If you are unsure about any step, consult a qualified electrician or professional technician.

<h2></h2>

## License
[CC BY-NC-SA 4.0](LICENSE), the same as GaggiMate: free for non-commercial use, with credit, and
changes shared under the same license. Third-party libraries in `lib/` keep their own licenses.

<h2></h2>

## Credits
- [GaggiMate](https://github.com/jniebuhr/gaggimate) by Caffinnova S.r.l., the original.
- Icons: Uicons by [Flaticon](https://www.flaticon.com/uicons) (see `icons/README.md`).
