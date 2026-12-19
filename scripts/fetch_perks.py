#!/usr/bin/env python3
"""Download every hero's minor and major perks from the Overwatch Wiki (Fandom) into data/perks.json.

Wiki text is CC BY-SA 3.0 (https://www.fandom.com/licensing). There are no public perk pick or win rates,
so the site ranks perks with rules of thumb (see perks.js), not stats.
Usage: python3 scripts/fetch_perks.py [data/ow-data.json] [data/perks.json]
"""
import json, os, re, sys, time, urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_guides import get, templates, fields, clean  # noqa: E402


def perks_of(w):
    m0 = re.search(r"^==\s*Perks\s*==\s*$", w, re.M)
    if not m0:
        return None
    m1 = re.search(r"^==[^=].*==\s*$", w[m0.end():], re.M)
    sec = w[m0.end(): m0.end() + m1.start()] if m1 else w[m0.end():]
    out = {"minor": [], "major": []}
    # The "=== Minor Perks ===" / "=== Major perks ===" headings win over each template's ability_type,
    # which the wiki sometimes gets wrong.
    parts = re.split(r"^===\s*(Minor|Major)\s+perks?\s*===\s*$", sec, flags=re.M | re.I)
    chunks = [(parts[i].lower(), parts[i + 1]) for i in range(1, len(parts) - 1, 2)] or [(None, sec)]
    bodies = [(head, b) for head, chunk in chunks for b in templates(chunk, ["Ability_details", "Ability details"])]
    for head, body in bodies:
        f = fields(body)
        name = clean(f.get("ability_name", ""))
        kind = head or clean(f.get("ability_type", "")).lower()
        tier = "major" if "major" in kind else "minor" if "minor" in kind else None
        if not name or not tier or any(p["name"] == name for p in out[tier]):
            continue
        out[tier].append({"name": name, "desc": clean(f.get("official_description") or f.get("old_description") or "")})
    return out if out["minor"] or out["major"] else None


def main(data_path="data/ow-data.json", out_path="data/perks.json"):
    heroes = json.load(open(data_path, encoding="utf-8"))["heroes"]
    res, missing = {}, []
    for h in heroes:
        p = perks_of(get(h["name"]) or "")
        if not p:
            missing.append(h["id"]); continue
        p["source"] = "https://overwatch.fandom.com/wiki/" + urllib.parse.quote(h["name"].replace(" ", "_")) + "#Perks"
        res[h["id"]] = p
        time.sleep(0.3)
    out = {"_about": "Hero perks from the Overwatch Wiki (CC BY-SA 3.0). Ranked on the site by rules of thumb, not stats.", "heroes": res}
    json.dump(out, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=0, separators=(",", ":"))
    print(f"{len(res)} heroes with perks; missing: {', '.join(missing) or 'none'}")


if __name__ == "__main__":
    main(*sys.argv[1:])
