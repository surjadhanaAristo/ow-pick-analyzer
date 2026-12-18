# Hero data snapshot

`ow-data.json` is the single data file the site reads. The site shows the snapshot date in its footer.

## What's in it
- **heroes** (55): id, name, role, subrole, color, portrait URL, and play style (poke / rush / dive, 0-100).
- **maps** (30 competitive) and **modes** (Control, Escort, Hybrid, Push, Flashpoint).
- **stats.byTier**: win / pick / ban % per hero for All, Bronze ... Grandmaster (Competitive Role Queue, PC, Americas).
- **stats.byMap**: the same per map (all ranks).
- **counters[a][b] = [rating, label]**: how hard hero b counters hero a. Positive means b wins. Labels: "Wins the 1v1", "Team pressure", "Mixed threat".
- **synergies[a]**: top 5 duo partners with their combined win rate.

## Other files
- **guides/<hero>.json**: abilities and written matchup tips from the Overwatch Wiki (CC BY-SA 3.0).
- **skins.json**: `heroes[id] = [{ n: skin name, img: thumbnail URL }]` from each hero's "Template:<Hero>_Skins" page on the Overwatch Wiki, made by `scripts/fetch_skins.py`. Only links are stored; the site loads the images from the wiki's image host. Heroes with no skins page yet (new heroes) are left out of the skin game.

## Sources
- Blizzard official hero stats: https://overwatch.blizzard.com/en-us/rates/
- Counterwatch (counters, synergies, play style): https://www.counterwatch.gg/ . Their terms allow personal, non-commercial use only. Ask them before publishing.

## Known gaps
- No source publishes attack vs defense splits, so side advice will come from map/mode rules in the scoring engine.
- Counter ratings are all ranks combined. Rank only changes win/pick rates.

## Refreshing after a patch
The data refreshes itself every Wednesday through the **Refresh hero data** GitHub Action (`.github/workflows/refresh-data.yml`). To refresh right away, open the repo's Actions tab, pick "Refresh hero data" and click **Run workflow**.

To run it by hand: `scripts/refresh.sh` from the repo root. It downloads to /tmp/owdl, rebuilds `data/ow-data.json`, and refuses to write the file if heroes, ranks, maps or counters are missing.
