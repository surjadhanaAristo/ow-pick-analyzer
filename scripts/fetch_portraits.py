#!/usr/bin/env python3
"""Small copies of the hero portraits, so the site doesn't load Blizzard's 256px PNGs (about 190 KB each)
to show them at 72px. Each portrait is saved as a 144px WebP (sharp on 2x screens) in data/portraits/.
data/portraits/index.json records which source image each copy came from, so a copy is only redone when
Blizzard's portrait changes. The site falls back to Blizzard's image for any hero without a copy.
Portrait art belongs to Blizzard Entertainment.

Usage: python3 scripts/fetch_portraits.py [data/ow-data.json] [data/portraits]
"""
import io, json, os, sys, time, urllib.request
from PIL import Image

SIZE = 144
UA = {"User-Agent": "ow-pick-analyzer-portraits/1.0 (personal hobby site)"}


def get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            if attempt == 3:
                print("  failed", url, e)
                return None
            time.sleep(2 * (attempt + 1))


def main(data_path="data/ow-data.json", out_dir="data/portraits"):
    heroes = json.load(open(data_path))["heroes"]
    os.makedirs(out_dir, exist_ok=True)
    index_path = os.path.join(out_dir, "index.json")
    index = json.load(open(index_path)) if os.path.exists(index_path) else {}
    done = 0
    for h in heroes:
        out = os.path.join(out_dir, h["id"] + ".webp")
        if index.get(h["id"]) == h["portrait"] and os.path.exists(out):
            continue
        raw = get(h["portrait"])
        if not raw:
            continue
        im = Image.open(io.BytesIO(raw)).convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
        im.save(out, "WEBP", quality=85, method=6)
        index[h["id"]] = h["portrait"]
        done += 1
    # Drop copies of heroes no longer in the data.
    ids = {h["id"] for h in heroes}
    for k in [k for k in index if k not in ids]:
        index.pop(k)
        try:
            os.remove(os.path.join(out_dir, k + ".webp"))
        except FileNotFoundError:
            pass
    with open(index_path, "w") as f:
        json.dump(dict(sorted(index.items())), f, indent=0)
    print(f"Portraits: {done} updated, {len(index)} in total.")


if __name__ == "__main__":
    main(*sys.argv[1:])
