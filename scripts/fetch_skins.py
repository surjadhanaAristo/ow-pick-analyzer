#!/usr/bin/env python3
"""List every hero skin with an image URL from the Overwatch Wiki (Fandom), for the skin guessing game.

Each hero's skins live in the wiki page "Template:<Hero>_Skins" (shown on <Hero>/Cosmetics). We read the
image file names used by that template ("<Hero>_Skin_<Skin name>.png") and ask the wiki API for a 360px
thumbnail URL on static.wikia.nocookie.net. The site hotlinks those thumbnails (with no Referer, which the
wiki's image host requires) and credits the wiki. Skin art itself belongs to Blizzard Entertainment.

Usage: python3 scripts/fetch_skins.py [data/ow-data.json] [data/skins.json]
"""
import json, re, sys, time, urllib.parse, urllib.request

API = "https://overwatch.fandom.com/api.php?"
UA = {"User-Agent": "ow-pick-analyzer-skins/1.0 (personal hobby site)"}
WIDTH = 360


def api(**params):
    params["format"] = "json"
    url = API + urllib.parse.urlencode(params)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            if attempt == 3:
                print("  failed", params.get("page") or params.get("titles", "")[:60], e)
                return {}
            time.sleep(2 * (attempt + 1))


def skin_files(hero_name):
    """File names like 'Ana_Skin_Classic.png' used by Template:<Hero>_Skins."""
    page = "Template:" + hero_name.replace(" ", "_") + "_Skins"
    res = api(action="parse", page=page, prop="images", redirects=1)
    files = res.get("parse", {}).get("images", [])
    return [f for f in files if re.search(r"_Skin_.+\.(png|jpe?g|webp)$", f, re.I)]


def skin_name(file):
    name = re.sub(r"\.(png|jpe?g|webp)$", "", file.split("_Skin_", 1)[1], flags=re.I)
    return name.replace("_", " ").strip()


def thumbs(files):
    """Map file name -> thumbnail URL, 50 files per request."""
    out = {}
    for i in range(0, len(files), 50):
        batch = files[i:i + 50]
        res = api(action="query", prop="imageinfo", iiprop="url", iiurlwidth=WIDTH,
                  titles="|".join("File:" + f for f in batch))
        norm = {n["to"]: n["from"] for n in res.get("query", {}).get("normalized", [])}
        for p in res.get("query", {}).get("pages", {}).values():
            info = (p.get("imageinfo") or [None])[0]
            if not info:
                continue
            src = norm.get(p["title"], p["title"]).replace("File:", "", 1).replace(" ", "_")
            out[src] = info.get("thumburl") or info.get("url")
        time.sleep(0.4)
    return out


def main(data_path="data/ow-data.json", out_path="data/skins.json"):
    data = json.load(open(data_path, encoding="utf-8"))
    result, summary = {}, []
    for h in data["heroes"]:
        files = skin_files(h["name"])
        urls = thumbs(files) if files else {}
        seen, skins = set(), []
        for f in files:
            n, u = skin_name(f), urls.get(f)
            if u and n.lower() not in seen:
                seen.add(n.lower())
                skins.append({"n": n, "img": u})
        if skins:
            result[h["id"]] = skins
        summary.append(f"{h['id']}: {len(skins)}")
        time.sleep(0.4)
    if sum(len(v) for v in result.values()) < 100:
        sys.exit("Too few skins found, keeping the old file.")
    out = {"source": "https://overwatch.fandom.com/wiki/Skins", "credit": "Skin images: Overwatch Wiki (Fandom). Skin art © Blizzard Entertainment.",
           "heroes": result}
    json.dump(out, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(", ".join(summary))
    print("Total skins:", sum(len(v) for v in result.values()))


if __name__ == "__main__":
    main(*sys.argv[1:])
