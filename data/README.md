# Hero data snapshot

`ow-data.json` is the single data file the site reads. Built 2026-12-17 (Season 6).

## What's in it
- **heroes** (55): id, name, role, subrole, color, portrait URL, and play style (poke / rush / dive, 0-100).
- **maps** (30 competitive) and **modes** (Control, Escort, Hybrid, Push, Flashpoint).
- **stats.byTier**: win / pick / ban % per hero for All, Bronze ... Grandmaster (Competitive Role Queue, PC, Americas).
- **stats.byMap**: the same per map (all ranks).
- **counters[a][b] = [rating, label]**: how hard hero b counters hero a. Positive means b wins. Labels: "Wins the 1v1", "Team pressure", "Mixed threat".
- **synergies[a]**: top 5 duo partners with their combined win rate.

## Sources
- Blizzard official hero stats: https://overwatch.blizzard.com/en-us/rates/
- Counterwatch (counters, synergies, play style): https://www.counterwatch.gg/ . Their terms allow personal, non-commercial use only. Ask them before publishing.

## Known gaps
- No source publishes attack vs defense splits, so side advice will come from map/mode rules in the scoring engine.
- Counter ratings are all ranks combined. Rank only changes win/pick rates.

## Refreshing after a patch
1. Run `scripts/fetch_blizzard.sh` and `scripts/fetch_counterwatch.sh`. They download to /tmp/owdl/raw and /tmp/owdl/cw (create those folders first).
2. `python3 -I scripts/build_data.py /tmp/owdl/raw /tmp/owdl/cw data/ow-data.json`
3. Check the summary line says heroes=55+ tiers=9 maps=30. Re-run a fetch if a map is missing (Blizzard sometimes times out).
