#!/usr/bin/env python3
"""Read the machine's themes, videos and bean list (GET only) into a fresh folder, every file checked
against its Content-Length and retried when cut or busy. Usage: pull_storage.py <machine> <out dir>"""
import json, os, sys, time, urllib.request
M, OUT = sys.argv[1], sys.argv[2]
def get(path, tries=8):
    last = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(f"http://{M}{path}", timeout=30) as r:
                data = r.read()
                cl = r.headers.get("Content-Length")
                if cl is not None and int(cl) != len(data):
                    raise IOError(f"cut: {len(data)} of {cl}")
                return data, r.headers.get("Content-Type", "")
        except Exception as e:
            last = e
            time.sleep(1.5 * (i + 1))
    raise SystemExit(f"FAILED {path}: {last}")
os.makedirs(OUT, exist_ok=False)
themes = json.loads(get("/api/custom-themes")[0])["themes"]
for t in themes:
    d = os.path.join(OUT, "ct", t["id"]); os.makedirs(d)
    meta, ct = get(f"/custom/{t['id']}/meta.json"); json.loads(meta)
    open(os.path.join(d, "meta.json"), "wb").write(meta)
    for n in ("page.webp", "thumb.webp"):
        data, ct = get(f"/custom/{t['id']}/{n}")
        if not data.startswith(b"RIFF"): raise SystemExit(f"{t['id']}/{n} is not a webp ({ct})")
        open(os.path.join(d, n), "wb").write(data)
print(f"themes: {len(themes)}")
vids = json.loads(get("/api/videos")[0])["videos"]
for v in vids:
    d = os.path.join(OUT, "vid", v["id"]); os.makedirs(d)
    data, ct = get(f"/vid/{v['id']}/video")
    if len(data) != v["size"]: raise SystemExit(f"{v['id']} video {len(data)} B, list says {v['size']}")
    open(os.path.join(d, "video"), "wb").write(data)
    data, ct = get(f"/vid/{v['id']}/still"); open(os.path.join(d, "still"), "wb").write(data)
    open(os.path.join(d, "name"), "w").write(v["name"])
    if v.get("once"): open(os.path.join(d, "once"), "w").write("1")
print(f"videos: {len(vids)}")
beans = get("/api/beans")[0]; json.loads(beans)
open(os.path.join(OUT, "beans.json"), "wb").write(beans)
print(f"beans: {len(json.loads(beans))}")
