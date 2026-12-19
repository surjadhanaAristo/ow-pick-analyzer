#!/usr/bin/env python3
"""Tiny color fingerprints of each hero portrait, used by Post-match review to suggest which hero is in a
scoreboard icon you tap. The browser can't read the portrait pixels itself (the image host sends no CORS
header), so they're computed here: the middle 80% of each portrait, shrunk to 6x6, as RGB hex.
Usage: python3 scripts/portrait_prints.py [data/ow-data.json] [data/portrait-prints.json]
"""
import io, json, sys, urllib.request
from PIL import Image

N = 6


def print_of(raw):
    im = Image.open(io.BytesIO(raw)).convert("RGBA")
    bg = Image.new("RGB", im.size, (32, 30, 40))
    bg.paste(im, mask=im.split()[3])
    w, h = bg.size
    m = 0.1
    bg = bg.crop((int(w * m), int(h * m), int(w * (1 - m)), int(h * (1 - m)))).resize((N, N), Image.BOX)
    return bg.tobytes().hex()


def main(data_path="data/ow-data.json", out_path="data/portrait-prints.json"):
    heroes = json.load(open(data_path, encoding="utf-8"))["heroes"]
    out = {"_about": f"{N}x{N} RGB fingerprints of the middle 80% of each hero portrait, for Post-match review.", "size": N, "prints": {}}
    for h in heroes:
        try:
            req = urllib.request.Request(h["portrait"], headers={"User-Agent": "ow-pick-analyzer/1.0"})
            out["prints"][h["id"]] = print_of(urllib.request.urlopen(req, timeout=30).read())
        except Exception as e:  # noqa: BLE001
            print("  skipped", h["id"], e)
    json.dump(out, open(out_path, "w"), separators=(",", ":"))
    print(len(out["prints"]), "portrait prints")


if __name__ == "__main__":
    main(*sys.argv[1:])
