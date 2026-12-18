#!/usr/bin/env python3
"""Download hero abilities and written matchup/synergy tips from the Overwatch Wiki (Fandom).

Wiki text is CC BY-SA 3.0 (https://www.fandom.com/licensing). Each output file keeps the source URL
so the site can credit it. Usage: python3 scripts/fetch_guides.py [data/ow-data.json] [data/guides]
"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request

API = "https://overwatch.fandom.com/api.php?action=parse&redirects=1&prop=wikitext&format=json&page="
UA = {"User-Agent": "ow-pick-analyzer-guides/1.0 (personal hobby site)"}


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", s.lower())


def get(title):
    for attempt in range(4):
        try:
            req = urllib.request.Request(API + urllib.parse.quote(title), headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)["parse"]["wikitext"]["*"]
        except Exception as e:  # noqa: BLE001
            if attempt == 3:
                print("  failed", title, e)
                return ""
            time.sleep(2 * (attempt + 1))


def templates(text, names):
    """Yield the bodies of top-level {{Name ...}} templates (handles nesting)."""
    i = 0
    while True:
        hits = [(text.find("{{" + n, i), n) for n in names]
        hits = [h for h in hits if h[0] >= 0]
        if not hits:
            return
        start, n = min(hits)
        depth, j = 0, start
        while j < len(text):
            if text.startswith("{{", j):
                depth += 1; j += 2; continue
            if text.startswith("}}", j):
                depth -= 1; j += 2
                if depth == 0:
                    break
                continue
            j += 1
        yield text[start + 2 + len(n):j - 2]
        i = j


def fields(body):
    """Split a template body into top-level `| key = value` fields."""
    out, depth, cur, j = [], 0, "", 0
    while j < len(body):
        if body.startswith("{{", j) or body.startswith("[[", j):
            depth += 1; cur += body[j:j + 2]; j += 2; continue
        if body.startswith("}}", j) or body.startswith("]]", j):
            depth -= 1; cur += body[j:j + 2]; j += 2; continue
        if body[j] == "|" and depth == 0:
            out.append(cur); cur = ""
        else:
            cur += body[j]
        j += 1
    out.append(cur)
    res = {}
    for f in out:
        if "=" in f:
            k, v = f.split("=", 1)
            res[k.strip()] = v.strip()
    return res


def clean(t):
    t = re.sub(r"<br\s*/?>\s*<br\s*/?>", "\n\n", t)
    t = re.sub(r"<ref[\s\S]*?(</ref>|/>)", "", t)
    prev = None
    while prev != t:
        prev = t
        t = re.sub(r"\{\{(?:al|Al|Ability link)\|(?:name=)?([^{}|]*)[^{}]*\}\}", r"\1", t)
        t = re.sub(r"\{\{(?:tt|tooltip)\|([^{}|]*)\|[^{}]*\}\}", r"\1", t)
        t = re.sub(r"\{\{(?:key)\|([^{}|]*)[^{}]*\}\}", r"[\1]", t)
        t = re.sub(r"\{\{[^{}]*\}\}", "", t)
    t = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", t)
    t = re.sub(r"<[^>]+>", " ", t).replace("'''", "").replace("''", "")
    t = re.sub(r"[ \t]+", " ", t)
    return "\n\n".join(p.strip() for p in t.split("\n\n") if p.strip())


def main(data_path="data/ow-data.json", out_dir="data/guides"):
    data = json.load(open(data_path, encoding="utf-8"))
    heroes = data["heroes"]
    by_norm = {norm(h["name"]): h["id"] for h in heroes}
    by_norm.update({norm(h["id"]): h["id"] for h in heroes})
    os.makedirs(out_dir, exist_ok=True)
    unknown = set()
    summary = []
    for h in heroes:
        w = get(h["name"])
        if not w:
            continue
        abilities = []
        sec = w
        m0 = re.search(r"^==\s*Abilities\s*==\s*$", w, re.M)
        if m0:
            m1 = re.search(r"^==[^=].*==\s*$", w[m0.end():], re.M)
            sec = w[m0.end(): m0.end() + m1.start()] if m1 else w[m0.end():]
        for body in templates(sec, ["Ability_details", "Ability details"]):
            f = fields(body)
            name = clean(f.get("ability_name", ""))
            if not name or any(a["name"] == name for a in abilities):
                continue
            abilities.append({"name": name, "key": clean(f.get("key", "")),
                              "type": clean(f.get("ability_type", "")).replace(";;", ", "),
                              "desc": clean(f.get("official_description") or f.get("old_description") or "")})
        vs, withh = {}, {}
        for body in templates(w, ["MatchupTable"]):
            f = fields(body)
            for k, v in f.items():
                m = re.match(r"(.+?)_(matchup|synergy)$", k)
                if not m or not v.strip():
                    continue
                key, kind = m.groups()
                hid = by_norm.get(norm(key))
                if not hid:
                    unknown.add(key); continue
                text = clean(v)
                if not text:
                    continue
                if kind == "matchup":
                    vs[hid] = {"rating": clean(f.get(key + "_rating", "")), "risk": clean(f.get(key + "_risk", "")), "text": text}
                else:
                    withh[hid] = {"rating": clean(f.get(key + "_synergy_rating", "")), "text": text}
        out = {"id": h["id"], "source": "https://overwatch.fandom.com/wiki/" + urllib.parse.quote(h["name"].replace(" ", "_")),
               "license": "CC BY-SA 3.0", "abilities": abilities, "vs": vs, "with": withh}
        json.dump(out, open(os.path.join(out_dir, h["id"] + ".json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        summary.append(f"{h['id']}: {len(abilities)} abilities, {len(vs)} matchups, {len(withh)} synergies")
        time.sleep(0.4)
    print("\n".join(summary))
    if unknown:
        print("Unmatched hero keys:", ", ".join(sorted(unknown)))


if __name__ == "__main__":
    main(*sys.argv[1:])
