"""Build data/ow-data.json from raw snapshots.
Usage: python3 -I build_data.py <raw_blizzard_dir> <cw_dir> <out_json>
raw_blizzard_dir: tier_<Tier>.html and map_<map-slug>.html from overwatch.blizzard.com/rates
cw_dir: h/<slug>.html (hero pages) and c/<slug>.html (counter pages) from counterwatch.gg
"""
import sys, os, re, json, html, unicodedata, datetime

MAPS = {
 "Control": ["antarctic-peninsula","busan","ilios","lijiang-tower","nepal","oasis","samoa"],
 "Escort": ["circuit-royal","dorado","havana","junkertown","rialto","route-66","shambali-monastery","watchpoint-gibraltar"],
 "Hybrid": ["blizzard-world","eichenwalde","hollywood","kings-row","midtown","neon-junction","numbani","paraiso"],
 "Push": ["colosseo","esperanca","new-queen-street","runasapi"],
 "Flashpoint": ["aatlis","new-junk-city","suravasa"],
}
MAP_NAMES = {"kings-row":"King's Row","esperanca":"Esperança","paraiso":"Paraíso","watchpoint-gibraltar":"Watchpoint: Gibraltar","route-66":"Route 66"}
TIERS = ["All","Bronze","Silver","Gold","Platinum","Emerald","Diamond","Master","Grandmaster"]

def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii","ignore").decode()
    return re.sub(r"[^a-z0-9]", "", s.lower())

def blizz_rows(path):
    s = html.unescape(open(path, encoding="utf-8").read())
    i = s.find('[{"id":"ana"')
    if i < 0: return None
    rows, _ = json.JSONDecoder().raw_decode(s[i:])
    return rows

def to_text(path):
    s = open(path, encoding="utf-8").read()
    s = re.sub(r"<script.*?</script>|<style.*?</style>", "", s, flags=re.S)
    s = re.sub(r'<a [^>]*href="/stats/overwatch/heroes/([a-z0-9-]+)"[^>]*>', r" [[\1]] ", s)
    s = re.sub(r"<h[23][^>]*>", "\n## ", s)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    return re.sub(r"[ \t\r\f\v\n]+", " ", s).replace("## ", "\n## ")

def main(bdir, cdir, out):
    base = blizz_rows(os.path.join(bdir, "tier_All.html"))
    heroes = []
    for r in base:
        h = r["hero"]
        heroes.append({"id": r["id"], "name": h["name"], "role": h["role"].lower(), "subrole": h["subrole"],
                       "color": "#" + h["color"][:6], "portrait": h["portrait"]})
    by_norm = {norm(h["name"]): h for h in heroes}
    by_norm.update({norm(h["id"]): h for h in heroes})

    def cells(rows):
        return {r["id"]: {"win": r["cells"]["winrate"], "pick": r["cells"]["pickrate"], "ban": r["cells"]["banrate"]} for r in rows}
    by_tier, by_map = {}, {}
    for t in TIERS:
        p = os.path.join(bdir, f"tier_{t}.html")
        if os.path.exists(p) and (rows := blizz_rows(p)): by_tier[t] = cells(rows)
    for mode, ms in MAPS.items():
        for m in ms:
            p = os.path.join(bdir, f"map_{m}.html")
            if os.path.exists(p) and (rows := blizz_rows(p)): by_map[m] = cells(rows)

    # Counterwatch
    slug_to_id = {}
    for f in os.listdir(os.path.join(cdir, "c")):
        slug = f[:-5]
        h = by_norm.get(norm(slug))
        if h: slug_to_id[slug] = h["id"]
        else: print("unmapped counterwatch slug:", slug, file=sys.stderr)
    counters = {}   # counters[a][b] = [rating, label]: how strongly hero b counters hero a (positive = b beats a)
    item = re.compile(r"\[\[([a-z0-9-]+)\]\] \d+ (.*?) ([+-]\d+(?:\.\d+)?|±0\.0) ")
    for slug, hid in slug_to_id.items():
        t = to_text(os.path.join(cdir, "c", f"{slug}.html"))
        i = t.find("## Tank"); j = t.find("Flip side")
        sec = t[i:j if j > 0 else None]
        row = {}
        for m in item.finditer(sec):
            other = slug_to_id.get(m.group(1))
            if not other: continue
            name = next(h["name"] for h in heroes if h["id"] == other)
            label = m.group(2).replace(name, "", 1).strip()
            val = 0.0 if m.group(3).startswith("±") else float(m.group(3))
            row[other] = [val, label or None]
        counters[hid] = row
    style, synergy = {}, {}
    for slug, hid in slug_to_id.items():
        p = os.path.join(cdir, "h", f"{slug}.html")
        if not os.path.exists(p): continue
        t = to_text(p)
        m = re.search(r"POKE (\d+) % RUSH (\d+) % DIVE (\d+) %", t)
        if m: style[hid] = {"poke": int(m.group(1)), "rush": int(m.group(2)), "dive": int(m.group(3))}
        i = t.find("## STRONGEST DUOS")
        if i >= 0:
            sec = t[i:t.find("##", i + 5)]
            synergy[hid] = [[slug_to_id[s], float(w)] for s, w in re.findall(r"\[\[([a-z0-9-]+)\]\] .*?(\d+\.\d)%", sec) if s in slug_to_id]
    for h in heroes:
        h["style"] = style.get(h["id"])

    data = {
        "meta": {"builtAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d"),
                 "notes": "Win/pick/ban: Blizzard official hero stats, Competitive Role Queue, PC, Americas. Counters, synergies and comp style: Counterwatch community data (personal, non-commercial use only).",
                 "sources": ["https://overwatch.blizzard.com/en-us/rates/", "https://www.counterwatch.gg/stats/overwatch/heroes"]},
        "tiers": TIERS,
        "modes": list(MAPS),
        "maps": [{"id": m, "name": MAP_NAMES.get(m, m.replace("-", " ").title()), "mode": mode} for mode, ms in MAPS.items() for m in ms],
        "heroes": heroes,
        "stats": {"byTier": by_tier, "byMap": by_map},
        "counters": counters,
        "synergies": synergy,
    }
    # Sanity checks: refuse to write a broken snapshot.
    problems = []
    if len(heroes) < 50: problems.append(f"only {len(heroes)} heroes")
    if len(by_tier) < 9: problems.append(f"only {len(by_tier)} rank tiers")
    if len(by_map) < len(data["maps"]): problems.append(f"only {len(by_map)} of {len(data['maps'])} maps")
    missing = [h["id"] for h in heroes if h["id"] not in counters]
    if len(missing) > 3: problems.append(f"no counter data for {missing}")
    if problems:
        sys.exit("Not writing snapshot: " + "; ".join(problems))
    # Keep the previous snapshot's rates so the site can show what changed since last week.
    if os.path.exists(out):
        try:
            old = json.load(open(out, encoding="utf-8"))
            if old.get("stats", {}).get("byTier") != data["stats"]["byTier"]:
                prev = {"builtAt": old.get("meta", {}).get("builtAt"),
                        "byTier": {t: {h: {k: v[k] for k in ("win", "pick") if k in v} for h, v in rows.items()}
                                   for t, rows in old["stats"]["byTier"].items()}}
                json.dump(prev, open(os.path.join(os.path.dirname(out), "prev-stats.json"), "w", encoding="utf-8"), separators=(",", ":"))
        except (ValueError, KeyError) as e:
            print("Could not read previous snapshot:", e)
    json.dump(data, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"heroes={len(heroes)} tiers={len(by_tier)} maps={len(by_map)} counterRows={len(counters)} styles={len(style)} synergies={len(synergy)}")

if __name__ == "__main__":
    main(*sys.argv[1:4])
