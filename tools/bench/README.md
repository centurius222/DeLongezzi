# Test bench and test tools

For testing only: nothing in this folder goes into a release. Releases build `delongezzi-single`; the
bench is a separate copy of the repo with `bench.patch` applied.

## The bench: a spare board that pretends to be a machine
- A spare ESP32-S3 N16R8 with nothing wired to it. `bench.patch` adds the fakes (`-DDLZ_BENCH`, env
  `delongezzi-bench`): a simulated boiler, probe, pump, pressure, puck, cup weight and water tank
  (`lib/GaggiMateController/src/peripherals/BenchModel.*`), test commands under `/api/bench/...`
  (`/api/bench/state` shows the fakes, `/api/bench/set?boiler=...` and others change them) and the
  network name `delongezzi-bench`. The firmware's own code (heater control, pump, pressure, flow,
  safety, the web page) runs unchanged on top of the fakes.
- Make one, always in a copy, never in your working tree:
  ```bash
  cp -r DeLongezzi /tmp/bench && cd /tmp/bench
  patch -p1 < tools/bench/bench.patch
  pio run -e delongezzi-bench -t upload --upload-port /dev/serial/by-id/<the spare>
  ```
  Then give it Wi-Fi with the WEB FLASHER's **Change Wi-Fi** (spare on USB) and open
  http://delongezzi-bench.local/.
- The patch was made against v2.3.x. If it stops applying after code changes, rebuild it: diff a clean
  copy against your bench copy.
- The heat-up check can trip on the bench (error 4, no shots start): restart the bench
  (`curl -X POST -d restart=1 http://delongezzi-bench.local/api/settings`).

## The fake scale: `fakescale.py`
- Your PC's Bluetooth pretends to be a WeighMyBru scale. Its weight comes from the bench's pretend cup
  (`/api/bench/state` "cup"), or a fixed value. Linux with BlueZ, `python3-dbus` and `python3-gi`.
- Once per PC start, in a terminal (they ask for your password):
  ```bash
  sudo rfkill unblock bluetooth
  sudo sh -c 'echo 48 > /sys/kernel/debug/bluetooth/hci0/adv_min_interval; echo 80 > /sys/kernel/debug/bluetooth/hci0/adv_max_interval'
  ```
  (with the default, slower announcements the board rarely finds it).
- The bench only accepts one scale: before building, put your PC's Bluetooth address (`bluetoothctl show`,
  written in lower case) in `#define DLZ_BENCH_SCALE` in the bench copy's
  `src/display/plugins/BLEScalePlugin.cpp`.
- Run `python3 tools/bench/fakescale.py delongezzi-bench.local`, then connect the bench to it:
  `curl -X POST -d uuid=<that address> http://delongezzi-bench.local/api/scales/connect`.
  Control page: http://127.0.0.1:18790/ (`/state`, `/fixed?g=12.5`, `/bench`, `/mute?s=10`, `/drop`).
- Afterwards: stop it and `bluetoothctl power off`.

## Test scripts
- Node 22 or newer (built-in `fetch` and `WebSocket`). Browser scripts use Playwright: install
  `playwright-core` and set `PLAYWRIGHT_CORE` to it if Node can't find it, and `CHROME` to a Chrome or
  Chromium binary (optional). `PYTHON` picks the Python that scripts start (default `python3`).
- Addresses: `delongezzi-bench.local` is the bench and `delongezzi.local` a machine; put an IP address in
  instead if your PC doesn't resolve `.local` names. Python tools that use the spare's USB port need
  `SPARE_PORT=/dev/serial/by-id/...`.
- **Most scripts change settings, upload files or run shots. Point them only at the bench.** Names ending
  in `_ro` only read. Never open a machine's USB serial port while it brews: that can restart the board.
- Read the comment at the top of each script. The ones used most:
  - `compare-storage.mjs`: a machine's themes and pictures, videos, effects, bean list and profiles
    against the repo's `storage/` and `data/p`, byte for byte (read only; release step 0).
  - `flowtest.mjs`, `pftest.mjs`: a 30 s bench profile shot, logging pressure, pump power, pump flow,
    puck flow (the FLOW display), weight and the scale state every second.
  - `pagecheck.mjs`, `shotshots.mjs`: screenshots of the bench's front page in a mode, or during and
    after a shot (FLOW, WEIGHT and the rest).
  - `scaletests.mjs`, `scaleconnect.mjs`, `wifidrops.mjs`, `storagefull.mjs`, `overheat.mjs`, `fuzz.mjs`,
    `soak.mjs`: scale drops, Wi-Fi drops, a full storage, an overheat stop, bad requests, long runs.
  - `improv.py`: Wi-Fi over Improv on USB (it takes the network from the bench's own settings export;
    never print or commit that file: it holds the password). `staticsite.mjs`: serves a demo build locally.
  - The rest are single tests from the bench runs (one problem each).

## Release checks (with `docs/HANDOVER.md` section 7)
1. `compare-storage.mjs` against the machine the release is made from: copy in whatever is new.
2. On the bench, one profile shot and one Manual shot, each with and without the fake scale: every
   number on the front page (FLOW, WEIGHT, PRESSURE, TEMP, the timer) must match what the pump and the
   scale do (`/api/bench/state`, the status). v2.3.0 to v2.3.4 showed FLOW 0 in profile shots because
   nobody checked this.
