"""Turn the Overwatch Wiki's matchup ratings (data/guides/*.json) into data/wiki-matchups.json.

Each wiki hero page rates matchups from that hero's side: STRONG means the page's hero is favored.
Output: {hero: {opponent: value}}, where value > 0 means hero is favored (VERY STRONG 5, STRONG 3,
EVEN 0, WEAK -3, VERY WEAK -5). "EVEN -> STRONG" uses the rating after the arrow. Priority-target
and mirror rows are skipped. The site blends this with the stats only where the two disagree.
Usage: python3 scripts/wiki_matchups.py [guides_dir] [out_file]
"""
import glob, json, os, sys

VALUE = {"VERY STRONG": 5, "STRONG": 3, "EVEN": 0, "WEAK": -3, "VERY WEAK": -5}

def main(guides="data/guides", out="data/wiki-matchups.json"):
    result = {}
    for path in sorted(glob.glob(os.path.join(guides, "*.json"))):
        hero = os.path.basename(path)[:-5]
        for opp, row in (json.load(open(path, encoding="utf-8")).get("vs") or {}).items():
            rating = (row.get("rating") or "").upper()
            if "MATCHUP" not in rating or "MIRROR" in rating or opp == hero:
                continue
            final = rating.split("->")[-1].replace("MATCHUP", "").strip()
            if final in VALUE:
                result.setdefault(hero, {})[opp] = VALUE[final]
    json.dump(result, open(out, "w", encoding="utf-8"), separators=(",", ":"), sort_keys=True)
    print(f"wiki matchups: {sum(len(v) for v in result.values())} rows for {len(result)} heroes")

if __name__ == "__main__":
    main(*sys.argv[1:])
