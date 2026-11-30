#!/usr/bin/env python3
"""Improv Wi-Fi over USB to the SPARE board (test bench only): a blank board gets the home Wi-Fi the way
the web flasher does it. The Wi-Fi name/password come from the bench's own settings export and are never
printed. Prints the board's state packets and the RPC answer (its address)."""
import json, sys, time
import os
import serial
PORT = os.environ.get("SPARE_PORT") or sys.exit("set SPARE_PORT to the spare's /dev/serial/by-id/... port")
exp = json.load(open(sys.argv[1]))["settings"]
ssid = next(v for k, v in exp.items() if k.lower() in ("wifissid", "ssid", "ws"))
pw = next(v for k, v in exp.items() if k.lower() in ("wifipassword", "wifipass", "wp"))
def packet(ptype, data):
    p = bytearray(b"IMPROV") + bytes([1, ptype, len(data)]) + bytes(data)
    p.append(sum(p) & 0xFF)
    p += b"\n"
    return bytes(p)
def rpc(cmd, data=b""):
    return packet(0x03, bytes([cmd, len(data)]) + data)
s = serial.Serial()
s.port = PORT; s.baudrate = 115200; s.dtr = False; s.rts = False; s.timeout = 0.2
s.open(); s.dtr = False; s.rts = False
print("port open (the board restarts); waiting 8 s", flush=True)
time.sleep(8); s.reset_input_buffer()
def read_packets(secs):
    buf = bytearray(); out = []; t = time.time()
    while time.time() - t < secs:
        buf += s.read(256)
        while True:
            i = buf.find(b"IMPROV")
            if i < 0 or len(buf) < i + 10: break
            ln = buf[i + 8]
            if len(buf) < i + 9 + ln + 1: break
            pk = buf[i:i + 9 + ln + 1]; del buf[:i + 9 + ln + 1]
            out.append((pk[7], bytes(pk[9:9 + ln])))
    return out
def show(pkts):
    for t, d in pkts:
        if t == 0x01: print("  state", {1: "awaiting authorization", 2: "authorized", 3: "provisioning", 4: "PROVISIONED"}.get(d[0], d[0]))
        elif t == 0x02: print("  error", {0: "none", 1: "invalid rpc", 2: "unknown rpc", 3: "UNABLE TO CONNECT", 4: "not authorized"}.get(d[0], d[0]))
        elif t == 0x04:
            cmd = d[0]; strings = []; j = 2
            while j < len(d): l = d[j]; strings.append(d[j + 1:j + 1 + l].decode(errors="replace")); j += 1 + l
            print("  answer to rpc", cmd, strings)
s.write(rpc(0x02)); show(read_packets(2))           # current state
s.write(rpc(0x03)); show(read_packets(2))           # device info
sd = ssid.encode(); pd = pw.encode()
s.write(rpc(0x01, bytes([len(sd)]) + sd + bytes([len(pd)]) + pd))
print("sent the Wi-Fi details (not printed)", flush=True)
show(read_packets(30))
s.close()
