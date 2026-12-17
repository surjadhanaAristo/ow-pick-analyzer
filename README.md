# Overwatch Pick Analyzer

A small website that helps you pick the best hero for an Overwatch 5v5 match, and explains why.

- **Custom mode:** set the map, side, rank and both teams. Your hero pool is ranked and graded, with the reasons behind each score.
- **Challenge mode:** random map, side and teams. Pick the best hero for your role and get graded A to F, with points, streaks and difficulty levels.
- **My pools:** save hero pools for you and your friends (stored in your browser).

## How picks are scored
`engine.js` adds up six factors, and each one comes with a plain-language reason:
1. Win rate at your rank (Blizzard official stats)
2. How the hero does on this map compared with other maps
3. Counter ratings against each enemy (Counterwatch)
4. Duo synergy with your teammates (Counterwatch, capped)
5. Fit with your team's play style: poke, rush or dive
6. An attack/defense rule of thumb. This one isn't from stats.

## Running it
It's a static site with no build step. Serve the folder (`python3 -m http.server`) and open http://localhost:8000. Opening `index.html` directly won't work because the page loads `data/ow-data.json`.

## Updating the data after a patch
See [data/README.md](data/README.md).

## Data and credits
Win, pick and ban rates come from [Blizzard's hero stats](https://overwatch.blizzard.com/en-us/rates/). Counters, synergies and play style come from [Counterwatch](https://www.counterwatch.gg/), whose terms allow personal, non-commercial use only. Hero portraits are © Blizzard Entertainment. To show letter badges instead, set `USE_PORTRAITS = false` in `app.js`. This is a fan project and isn't affiliated with Blizzard.
