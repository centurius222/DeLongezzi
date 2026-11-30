#!/usr/bin/env python3
"""Reset server for the SPARE board (test bench only). Opening a USB serial port on Linux resets the chip
(the kernel raises the lines on open), so the port is opened ONCE here and kept open; each line "R" on stdin
then pulses reset at that exact moment and answers "done <ms since start>". DTR (boot pin) always released."""
import sys, time
import os
import serial
PORT = os.environ.get("SPARE_PORT") or sys.exit("set SPARE_PORT to the spare's /dev/serial/by-id/... port")  # the spare only
s = serial.Serial()
s.port = PORT
s.dtr = False
s.rts = False
s.open()
s.dtr = False
s.rts = False
t0 = time.time()
print("open", flush=True)
for line in sys.stdin:
    if line.strip() == "R":
        s.dtr = False
        s.rts = True
        time.sleep(0.1)
        s.rts = False
        print(f"done {int((time.time() - t0) * 1000)}", flush=True)
