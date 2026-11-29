#!/usr/bin/env bash
set -euo pipefail
# Build the full release file from this repo alone: the program plus the storage in one 16 MB file,
# written at 0x0 (like delongezzi-vX.Y.Z.bin on the Releases page). NVS is left blank, so the file
# carries no Wi-Fi details or passwords. Writing it to a board replaces everything on it.
#
# The storage is storage/ (the themes in ct/, the brew-button videos in vid/, the brew-button
# effects fx.json, the bean list beans.json) plus the starter profiles from data/p; the cache tags are made here. The fonts are in
# the page itself.
# Needs PlatformIO (pio); on Windows use WSL. Details: docs/HANDOVER.md section 6.
#
# Usage (plain terminal):
#   bash scripts/build_release.sh    # -> delongezzi-<version>.bin and the theme backup
#                                    #    delongezzi-themes-<version>.json in the repo folder
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

ENV=delongezzi-single
BUILD=".pio/build/$ENV"
CORE="${PLATFORMIO_CORE_DIR:-$HOME/.platformio}"
# esptool runs on the Python PlatformIO itself uses (it has pyserial); a plain python3 may not.
PY="$(pio system info 2>/dev/null | awk '/^Python Executable/ {print $NF}')"
[ -x "${PY:-}" ] || PY=python3

# Offsets and sizes come from the partition table, so a changed table can't give a wrong file.
part() { awk -F', *' -v n="$1" '$1 == n {print $4, $5}' partitions_16mb.csv; }
read -r APP_OFFSET _ <<< "$(part app0)"
read -r FS_OFFSET FS_SIZE <<< "$(part spiffs)"
if [ -z "${APP_OFFSET:-}" ] || [ -z "${FS_SIZE:-}" ]; then
  echo "partitions_16mb.csv has no app0 or spiffs line" >&2
  exit 1
fi

# PlatformIO's tools in the versions espressif32@6.12.0 uses (platformio.ini). Another ESP32
# platform may have put other versions in the plain folders, so every copy is looked at.
pkg() {
  local d
  for d in "$CORE/packages/$1" "$CORE/packages/$1"@*; do
    if grep -qs "\"version\": *\"$2" "$d/package.json"; then echo "$d"; return 0; fi
  done
  return 1
}
need() { pkg "$1" "$2" || { echo "PlatformIO's $1 ${2}x is missing in $CORE/packages" >&2; exit 1; }; }

# At a vX.Y.Z tag this is the release's own name; other builds get git's longer name (and no
# version inside the firmware, see scripts/auto_firmware_version.py).
VERSION="$(git describe --tags --dirty --exclude nightly --exclude db 2>/dev/null || echo dev)"
OUT="delongezzi-$VERSION.bin"

# Reproducible: the same commit gives the same program, on any day. The program's build times
# (scripts/auto_firmware_version.py) and the storage files' times take the commit's time; the
# storage image still differs in a few bytes, as mklittlefs stores each folder's change time.
# With uncommitted changes (or no git) it's the real time, as in a plain pio run.
if [ -z "${SOURCE_DATE_EPOCH:-}" ]; then
  if git diff --quiet HEAD 2>/dev/null; then
    SOURCE_DATE_EPOCH="$(git log -1 --format=%ct)"
  else
    SOURCE_DATE_EPOCH="$(date +%s)"
  fi
fi
export SOURCE_DATE_EPOCH

# The web page is the committed one (src/display/webassets, made by scripts/build_webui.sh). Stop
# if it's missing (the build would serve an empty page) or older than the last change in web/.
for f in web_ui.bin web_ui_blob.S web_ui_manifest.h; do
  if [ ! -f "src/display/webassets/$f" ]; then
    echo "src/display/webassets/$f is missing: run scripts/build_webui.sh" >&2
    exit 1
  fi
done
if git diff --quiet HEAD 2>/dev/null; then
  page="$(git log -1 --format=%H -- src/display/webassets)"
  web="$(git log -1 --format=%H -- web ':!web/src/demo' ':!web/demo.html' ':!web/vite.demo.config.js' ':!web/*.md')"
  if [ -n "$web" ] && { [ -z "$page" ] || ! git merge-base --is-ancestor "$web" "$page"; }; then
    echo "web/ changed after the page was last built ($(git log -1 --format='%h %s' "$web"))." >&2
    echo "Run scripts/build_webui.sh and commit the page first." >&2
    exit 1
  fi
fi

echo ">> Building the program..."
# From clean: parts compiled earlier would keep their old build times.
pio run -e "$ENV" -t clean > /dev/null
pio run -e "$ENV"

ESPTOOL="$(need tool-esptoolpy 2.40900.)/esptool.py"
BOOT_APP0="$(need framework-arduinoespressif32 3.20017.)/tools/partitions/boot_app0.bin"
# PlatformIO installs its mklittlefs only for a filesystem build.
pkg tool-mklittlefs 1.203. > /dev/null || pio run -e "$ENV" -t buildfs > /dev/null
MKLITTLEFS="$(need tool-mklittlefs 1.203.)/mklittlefs"

echo ">> Making the storage..."
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
# Only files git tracks go in, so stray or uncommitted extra files can't; without git (a source
# zip) the folders are taken as they are.
if git rev-parse --is-inside-work-tree > /dev/null 2>&1; then
  git ls-files -z -- storage data/p |
    while IFS= read -r -d '' f; do
      [ -f "$f" ] || continue # deleted, not committed yet
      mkdir -p "$TMP/src/$(dirname "$f")"
      cp "$f" "$TMP/src/$f"
    done
else
  mkdir -p "$TMP/src/data"
  cp -R storage "$TMP/src/"
  cp -R data/p "$TMP/src/data/"
fi
mkdir -p "$TMP/data"
cp -R "$TMP/src/storage/." "$TMP/data/"
cp -R "$TMP/src/data/p" "$TMP/data/p"
# Cache tags: the board sends each theme and video folder's tag as the ETag, and a browser
# keeps its copy until the tag changes, so every tag is made here from the folder's files.
sha256() { if command -v sha256sum > /dev/null; then sha256sum; else shasum -a 256; fi; }
for d in "$TMP"/data/ct/*/ "$TMP"/data/vid/*/; do
  hash="$(cd "$d" && LC_ALL=C ls -A | grep -vx tag | while read -r f; do echo "$f"; cat "$f"; done | sha256 | cut -c1-16)"
  printf '"h-%s"' "$hash" > "$d/tag"
done
# mklittlefs stores each file's time: the commit's, not the checkout's.
"$PY" -c 'import os, sys
t = int(sys.argv[1])
for d, ds, fs in os.walk(sys.argv[2]):
    for n in ds + fs:
        os.utime(os.path.join(d, n), (t, t))
os.utime(sys.argv[2], (t, t))' "$SOURCE_DATE_EPOCH" "$TMP/data"
"$MKLITTLEFS" -c "$TMP/data" -b 4096 -p 256 -s "$FS_SIZE" "$TMP/storage.bin" > /dev/null

echo ">> Merging the release file..."
# Flash mode, speed and size stay as PlatformIO wrote them into the bootloader.
"$PY" "$ESPTOOL" --chip esp32s3 merge_bin -o "$OUT" \
  0x0 "$BUILD/bootloader.bin" 0x8000 "$BUILD/partitions.bin" 0xe000 "$BOOT_APP0" \
  "$APP_OFFSET" "$BUILD/firmware.bin" "$FS_OFFSET" "$TMP/storage.bin"

echo ">> Making the theme backup..."
# For Settings > Custom Themes > Restore themes (the page's own backup format), made from the
# storage's themes and brew-button effects (fx.json; format 3, since v2.3.4) and attached to the
# release next to the .bin, instead of a second copy in git.
THEMES="delongezzi-themes-$VERSION.json"
FX='[]'
if [ -f "$TMP/data/fx.json" ]; then
  FX="$("$PY" -c 'import json, sys; print(json.dumps(json.load(open(sys.argv[1], encoding="utf-8"))["effects"], separators=(",", ":")))' "$TMP/data/fx.json")"
fi
b64() { base64 | tr -d '\n'; }
{
  printf '{"format":"delongezzi-custom-themes","version":3,"themes":['
  for d in "$TMP"/data/ct/*/; do
    printf '%s\t%s\n' "$(sed -n 's/^{"name":"\([^"]*\)".*/\1/p' "$d/meta.json")" "$(basename "$d")"
  done | LC_ALL=C sort | {
    sep=""
    while IFS="$(printf '\t')" read -r _name id; do
      printf '%s{"id":"%s","meta":%s,"picture":"%s"}' "$sep" "$id" "$(cat "$TMP/data/ct/$id/meta.json")" \
        "$(b64 < "$TMP/data/ct/$id/page.webp")"
      sep=","
    done
  }
  printf '],"videos":[],"effects":%s}' "$FX"
} > "$THEMES"

echo ">> Done: $OUT ($(wc -c < "$OUT") bytes) and $THEMES"
sha256sum "$OUT" "$THEMES" 2>/dev/null || shasum -a 256 "$OUT" "$THEMES"
