#!/usr/bin/env python3
"""Pretend WeighMyBru scale on this PC's Bluetooth, for the test bench (PLAN_988_BENCH.md).

Rebuilt 2026-11-27 from the notes of the 2026-11-25 version and the project's WeighMyBru driver
(lib/esp-arduino-ble-scales/src/scales/weighmybru.cpp, read only):
- advertises as "WeighMyBru-TEST" (the driver picks any name starting "WeighMyBru"), FOUR advertisement
  instances (with one, half the connections got no answer for 30 s);
- service 6E400001, weight 6E400002 (notify), command 6E400003 (write; the driver also subscribes);
- weight frame: 20 bytes, [0]=0x03 [1]=0x0B, [6]='+'/'-', [7..9] = grams*100 (24 bit, big endian),
  [19] = XOR of bytes 0..18; 10 frames a second;
- tare from the machine: 03 0A 01 01 00 <xor> -> zero at the current weight.
  Never send a SYSTEM (0x0A) frame: the driver answers one with a tare.
Weight comes from the bench's pretend cup (/api/bench/state "cup"), or a fixed value.

Control (localhost only): http://127.0.0.1:18790/
  /state                  what it sends now
  /fixed?g=12.5           send a fixed weight      /bench   back to the bench cup
  /mute?s=10              stop sending frames for s seconds (a silent scale)
  /drop                   cut the link: Bluetooth adapter off and on (never Device1.Disconnect)
Args: bench address (default delongezzi-bench.local)
"""
import json
import subprocess
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

import dbus
import dbus.exceptions
import dbus.mainloop.glib
import dbus.service
from gi.repository import GLib

BENCH = sys.argv[1] if len(sys.argv) > 1 else "delongezzi-bench.local"
NAME = "WeighMyBru-TEST"
SVC = "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
WEIGHT = "6e400002-b5a3-f393-e0a9-e50e24dcca9e"
CMD = "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

BLUEZ = "org.bluez"
GATT_MGR = "org.bluez.GattManager1"
ADV_MGR = "org.bluez.LEAdvertisingManager1"
PROPS = "org.freedesktop.DBus.Properties"
OM = "org.freedesktop.DBus.ObjectManager"

state = {"source": "bench", "fixed": 0.0, "raw": 0.0, "tare": 0.0, "muteUntil": 0.0, "frames": 0,
         "tares": 0, "writes": 0, "notifying": False, "benchOk": False}
lock = threading.Lock()


def log(msg):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def frame(grams):
    v = int(round(abs(grams) * 100)) & 0xFFFFFF
    b = [0] * 20
    b[0], b[1] = 0x03, 0x0B
    b[6] = 45 if grams < 0 else 43
    b[7], b[8], b[9] = (v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF
    c = b[0]
    for i in range(1, 19):
        c ^= b[i]
    b[19] = c
    return b


def bench_poller():
    while True:
        try:
            with urllib.request.urlopen(f"http://{BENCH}/api/bench/state", timeout=2) as r:
                cup = float(json.loads(r.read())["cup"])
            with lock:
                if state["source"] == "bench":
                    state["raw"] = cup
                state["benchOk"] = True
        except Exception:
            with lock:
                state["benchOk"] = False
        time.sleep(0.15)


class Application(dbus.service.Object):
    def __init__(self, bus):
        self.path = "/dlzbench"
        self.services = []
        dbus.service.Object.__init__(self, bus, self.path)

    @dbus.service.method(OM, out_signature="a{oa{sa{sv}}}")
    def GetManagedObjects(self):
        out = {}
        for s in self.services:
            out[s.path] = s.props()
            for c in s.chars:
                out[c.path] = c.props()
        return out


class Service(dbus.service.Object):
    def __init__(self, bus, index, uuid):
        self.path = f"/dlzbench/service{index}"
        self.uuid = uuid
        self.chars = []
        dbus.service.Object.__init__(self, bus, self.path)

    def props(self):
        return {"org.bluez.GattService1": {"UUID": self.uuid, "Primary": True,
                                           "Characteristics": dbus.Array([c.path for c in self.chars], signature="o")}}


class Char(dbus.service.Object):
    def __init__(self, bus, index, uuid, flags, service):
        self.path = f"{service.path}/char{index}"
        self.uuid = uuid
        self.flags = flags
        self.service = service
        self.value = []
        self.notifying = False
        dbus.service.Object.__init__(self, bus, self.path)

    def props(self):
        return {"org.bluez.GattCharacteristic1": {"Service": dbus.ObjectPath(self.service.path), "UUID": self.uuid,
                                                  "Flags": self.flags, "Descriptors": dbus.Array([], signature="o")}}

    @dbus.service.method(PROPS, in_signature="s", out_signature="a{sv}")
    def GetAll(self, interface):
        return self.props()["org.bluez.GattCharacteristic1"]

    @dbus.service.method("org.bluez.GattCharacteristic1", in_signature="a{sv}", out_signature="ay")
    def ReadValue(self, options):
        return dbus.Array([dbus.Byte(x) for x in self.value], signature="y")

    @dbus.service.method("org.bluez.GattCharacteristic1", in_signature="aya{sv}")
    def WriteValue(self, value, options):
        b = [int(x) for x in value]
        with lock:
            state["writes"] += 1
            if len(b) >= 3 and b[0] == 0x03 and b[1] == 0x0A and b[2] == 0x01:
                state["tare"] = state["raw"]
                state["tares"] += 1
                log(f"TARE from the machine at {state['raw']:.2f} g")

    @dbus.service.method("org.bluez.GattCharacteristic1")
    def StartNotify(self):
        self.notifying = True
        with lock:
            state["notifying"] = True
        log(f"notify ON  {self.uuid[:8]}")

    @dbus.service.method("org.bluez.GattCharacteristic1")
    def StopNotify(self):
        self.notifying = False
        log(f"notify OFF {self.uuid[:8]}")
        with lock:
            state["notifying"] = any(c.notifying for c in self.service.chars)

    @dbus.service.signal(PROPS, signature="sa{sv}as")
    def PropertiesChanged(self, interface, changed, invalidated):
        pass

    def notify(self, data):
        self.value = data
        if self.notifying:
            self.PropertiesChanged("org.bluez.GattCharacteristic1",
                                   {"Value": dbus.Array([dbus.Byte(x) for x in data], signature="y")}, [])


class Advert(dbus.service.Object):
    def __init__(self, bus, index):
        self.path = f"/dlzbench/adv{index}"
        dbus.service.Object.__init__(self, bus, self.path)

    @dbus.service.method(PROPS, in_signature="s", out_signature="a{sv}")
    def GetAll(self, interface):
        return {"Type": "peripheral", "LocalName": NAME, "Discoverable": True}

    @dbus.service.method("org.bluez.LEAdvertisement1")
    def Release(self):
        pass


def main():
    dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
    bus = dbus.SystemBus()
    adapter = "/org/bluez/hci0"
    app = Application(bus)
    svc = Service(bus, 0, SVC)
    weight = Char(bus, 0, WEIGHT, ["read", "notify"], svc)
    cmd = Char(bus, 1, CMD, ["write", "write-without-response", "notify"], svc)
    svc.chars = [weight, cmd]
    app.services = [svc]
    loop = GLib.MainLoop()

    def registered(what):
        return lambda *a: log(f"{what} registered")

    def failed(what):
        return lambda e: log(f"{what} FAILED: {e}")

    def register_all():
        gm = dbus.Interface(bus.get_object(BLUEZ, adapter), GATT_MGR)
        gm.RegisterApplication(app.path, {}, reply_handler=registered("GATT"), error_handler=failed("GATT"))
        am = dbus.Interface(bus.get_object(BLUEZ, adapter), ADV_MGR)
        for i in range(4):
            if not hasattr(main, "adverts"):
                main.adverts = []
            if len(main.adverts) <= i:
                main.adverts.append(Advert(bus, i))
            am.RegisterAdvertisement(main.adverts[i].path, {}, reply_handler=registered(f"advert {i}"),
                                     error_handler=failed(f"advert {i}"))

    register_all()

    def tick():
        with lock:
            muted = time.time() < state["muteUntil"]
            g = (state["fixed"] if state["source"] == "fixed" else state["raw"]) - state["tare"]
            if not muted:
                state["frames"] += 1
        if not muted:
            weight.notify(frame(g))
        return True

    GLib.timeout_add(100, tick)

    def power(on):
        dbus.Interface(bus.get_object(BLUEZ, adapter), PROPS).Set("org.bluez.Adapter1", "Powered", dbus.Boolean(on))

    class Ctl(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            from urllib.parse import urlparse, parse_qs
            u = urlparse(self.path)
            q = {k: v[0] for k, v in parse_qs(u.query).items()}
            msg = "ok"
            with lock:
                if u.path == "/fixed":
                    state["source"], state["fixed"] = "fixed", float(q.get("g", 0))
                elif u.path == "/bench":
                    state["source"] = "bench"
                elif u.path == "/mute":
                    state["muteUntil"] = time.time() + float(q.get("s", 10))
            if u.path == "/drop":
                def cut():
                    log("DROP: adapter off")
                    power(False)
                    time.sleep(3)
                    power(True)
                    log("DROP: adapter on, registering again")
                    GLib.idle_add(lambda: (register_all(), False)[1])
                threading.Thread(target=cut, daemon=True).start()
                msg = "dropping"
            with lock:
                body = json.dumps({**state, "sending": round((state["fixed"] if state["source"] == "fixed" else state["raw"]) - state["tare"], 2), "msg": msg})
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(body.encode())

    threading.Thread(target=bench_poller, daemon=True).start()
    threading.Thread(target=lambda: HTTPServer(("127.0.0.1", 18790), Ctl).serve_forever(), daemon=True).start()
    log(f"pretend scale {NAME} up; weight from http://{BENCH}/api/bench/state; control http://127.0.0.1:18790/state")
    loop.run()


if __name__ == "__main__":
    main()
