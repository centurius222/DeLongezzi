#!/usr/bin/env python3
"""Reset the SPARE board (test bench only) like a power cut, at an exact moment.
USB-Serial/JTAG: RTS = chip reset, DTR = boot pin. DTR stays released (False) the whole time so the
chip always boots the app, never the bootloader (esptool's own hard_reset sequence).
Usage: resetter.py [delay_ms]   (waits delay_ms after start, then resets)"""
import sys, time
import os
import serial
PORT = os.environ.get("SPARE_PORT") or sys.exit("set SPARE_PORT to the spare's /dev/serial/by-id/... port")  # the spare, never the machine
delay = float(sys.argv[1]) / 1000 if len(sys.argv) > 1 else 0
s = serial.Serial()
s.port = PORT
s.dtr = False
s.rts = False
s.open()
time.sleep(delay)
s.dtr = False
s.rts = True     # hold in reset
time.sleep(0.1)
s.rts = False    # release: boots the app (boot pin released)
s.close()
print(f"reset after {delay * 1000:.0f} ms", flush=True)
