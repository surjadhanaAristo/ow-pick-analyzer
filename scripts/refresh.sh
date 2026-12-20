#!/bin/bash
# Re-download the stats and rebuild data/ow-data.json.
# Usage: scripts/refresh.sh   (run from the repo root)
set -euo pipefail
OUT=${OUT:-/tmp/owdl}
RAW=$OUT/raw; CW=$OUT/cw
mkdir -p "$RAW" "$CW/h" "$CW/c"
UA="Mozilla/5.0 (compatible; ow-pick-analyzer data refresh)"

# fetch URL FILE MARKER: retry up to 4 times until the file contains MARKER
fetch() {
  for i in 1 2 3 4; do
    if curl -sL --max-time 60 -A "$UA" "$1" -o "$2" && grep -q "$3" "$2"; then return 0; fi
    sleep $((i * 10))
  done
  echo "failed: $1" >&2; return 1
}

B="https://overwatch.blizzard.com/en-us/rates/?input=PC&region=Americas&role=All&rq=1"
for t in All Bronze Silver Gold Platinum Emerald Diamond Master Grandmaster; do
  fetch "$B&map=all-maps&tier=$t" "$RAW/tier_$t.html" 'winrate'; sleep 2
done
MAPS=$(python3 -I -c "import json;print(' '.join(m['id'] for m in json.load(open('data/ow-data.json'))['maps']))")
for m in $MAPS; do
  fetch "$B&map=$m&tier=All" "$RAW/map_$m.html" 'winrate'; sleep 2
done

# Counterwatch hero list comes from one counters page, so new heroes are picked up automatically.
fetch "https://www.counterwatch.gg/stats/overwatch/counters/ana" "$CW/c/ana.html" 'Flip side'
SLUGS=$(grep -o 'href="/stats/overwatch/heroes/[a-z0-9-]*"' "$CW/c/ana.html" | sed 's#.*/##; s#"##' | sort -u)
for s in $SLUGS ana; do
  fetch "https://www.counterwatch.gg/stats/overwatch/heroes/$s" "$CW/h/$s.html" 'STRONGEST DUOS'; sleep 2
  [ "$s" = ana ] || { fetch "https://www.counterwatch.gg/stats/overwatch/counters/$s" "$CW/c/$s.html" 'Flip side'; sleep 2; }
done

python3 -I scripts/build_data.py "$RAW" "$CW" data/ow-data.json

# Hero abilities and written tips from the Overwatch Wiki (optional; never blocks the stats refresh).
python3 scripts/fetch_guides.py data/ow-data.json data/guides && python3 -I scripts/wiki_matchups.py data/guides data/wiki-matchups.json || echo "Skipped wiki guides."

# Skin list + image links for the skin guessing game (optional; never blocks the stats refresh).
python3 scripts/fetch_skins.py data/ow-data.json data/skins.json || echo "Skipped wiki skins."
python3 scripts/fetch_perks.py data/ow-data.json data/perks.json || echo "Skipped wiki perks."
python3 scripts/portrait_prints.py data/ow-data.json data/portrait-prints.json || echo "Skipped portrait prints."
# Small portrait copies the site shows (optional; heroes without one fall back to Blizzard's image).
python3 scripts/fetch_portraits.py data/ow-data.json data/portraits || echo "Skipped portrait copies."
