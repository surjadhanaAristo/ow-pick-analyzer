<div align="center">

<img src="icons/icon-192.png" width="96" alt="Pick Analyzer icon">

# Pick Analyzer

**Pick the right Overwatch hero for the map and both team comps, and see exactly why.**

[![Open the site](https://img.shields.io/badge/▶_open_the_site-ffb26b?style=for-the-badge&labelColor=1a1316)](https://surjadhanaaristo.github.io/ow-pick-analyzer/)
[![Weekly data refresh](https://img.shields.io/github/actions/workflow/status/surjadhanaAristo/ow-pick-analyzer/refresh-data.yml?label=weekly%20data&style=for-the-badge&labelColor=1a1316&color=9ee6a8)](../../actions/workflows/refresh-data.yml)
![Overwatch 5v5](https://img.shields.io/badge/overwatch-5v5-ff8fa3?style=for-the-badge&labelColor=1a1316)
![No build step](https://img.shields.io/badge/no_build_step-plain_JS-8ec5ff?style=for-the-badge&labelColor=1a1316)

<img src="docs/custom.jpg" width="860" alt="Custom mode: map banner with the objective route, and both teams">

</div>

---

## ✨ What it does

<table>
<tr>
<td width="50%" valign="top">

### 🎯 Custom
Set the map, side, rank and both teams. Your hero pool is ranked and graded from **S** to **F**, and every score is broken into bullet-point reasons. You also get:
- a **game plan** for your hero against each enemy and with each teammate
- a **swap advisor** for mid-match decisions
- a **"Why not X?"** button that shows what would make any hero the best pick

</td>
<td width="50%" valign="top">

### 🎲 Challenge
You get a random map and teams, and you pick the best hero from your pool. Rounds give points and build streaks, and each finished run gets a review of the picks you missed. Modes:
- **Endless** and **Timed** (15 seconds per pick)
- **Ban phase**: ban the hero who would hurt your team most
- **Infinite**: every hero, Easy/Normal/Hard, and the run ends at your first pick below B
- **Skins**: guess the hero from a cropped skin (Easy/Medium/Hard = big/medium/tiny crop)
- **Daily**: the same 5 rounds for everyone, in Picks, Ban phase, Timed or Skins, so you can compare scores with friends

</td>
</tr>
<tr>
<td valign="top">

### 📊 Pool report
Shows your pool's map coverage, the threats you have no answer for, who to ban, and the best hero to learn next. Click an icon to remove a hero from the pool or add a suggested one.

### 🗺️ Maps
The top 3 heroes for each map and role, with tips for playing each of them on that map.

</td>
<td valign="top">

### 🦸 Heroes
Each hero has a page with:
- win rate by rank, best and worst maps, counters and duos
- **how to play** them: their job, play style, key tools and abilities
- **head-to-head** against any hero: who wins, why (from both kits), and how to fight back

There's also a side-by-side **compare** and a **patch changes** view that shows who's rising or falling each week.

</td>
</tr>
</table>

<div align="center">
<img src="docs/challenge.jpg" width="49%" alt="Challenge mode with a prismatic S grade">
<img src="docs/hero.jpg" width="49%" alt="Hero page">
<br>
<img src="docs/phone.jpg" width="260" alt="Game plan on a phone">
</div>

> 📱 **Install it like an app:** tap the ⤓ button in the header. On iPhone, use Safari's Share menu and then **Add to Home Screen**. Once installed, it opens full screen and works offline.

---

## 🧮 How picks are scored

`engine.js` adds up six factors. Each one comes with a plain-language reason.

| Factor | Source | What it means |
|---|---|---|
| **Rank** | Blizzard official stats | Win rate at your rank (50% is even) |
| **Map** | Blizzard official stats | How the hero does on this map compared with all maps |
| **Matchups** | Counterwatch | Counter ratings against each enemy |
| **Duos** | Counterwatch | Win rate when paired with each teammate (capped) |
| **Comp** | Counterwatch | Fit with your team's poke, rush or dive style |
| **Side** | Rule of thumb | Attack or defense lean on Escort and Hybrid maps |

Grades compare your pick with the best option: the top answer is an **S**, #2 is at least a **B**, and #3 is at least a **C**.

## 🔄 Data refresh

A [GitHub Action](.github/workflows/refresh-data.yml) runs **every Wednesday** and does four things:
- pulls fresh rates and matchups
- re-downloads hero guides from the wiki
- refreshes the skin list for the skin guessing game
- keeps last week's numbers so the site can show what changed

To refresh by hand, for example right after a patch, go to **Actions → Refresh hero data → Run workflow**. See [data/README.md](data/README.md) for details.

## 🛠️ Run it locally

It's a static site with no build step:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

Opening `index.html` directly won't work, because the page loads JSON files from `data/`.

**Dev mode:** sign in (top right) with an account that has the `dev` role to turn on engine details, like why each Daily pick ranks above the next. The role is `app_metadata.role = "dev"`, set in Supabase (see "Sign-in setup" below). Everyone else never sees the option.

## 🙏 Credits

- **Win, pick and ban rates:** [Blizzard's hero stats](https://overwatch.blizzard.com/en-us/rates/)
- **Counters, synergies and play styles:** [Counterwatch](https://www.counterwatch.gg/). Their terms allow personal, non-commercial use only.
- **Abilities, matchup tips and map art:** the [Overwatch Wiki](https://overwatch.fandom.com/), [CC BY-SA 3.0](https://www.fandom.com/licensing). The tips in `data/guides/` are shared under the same license.
- **Skin list and skin images (Skins tab):** the [Overwatch Wiki](https://overwatch.fandom.com/wiki/Skins). `scripts/fetch_skins.py` saves skin names and links to the wiki's image host in `data/skins.json`; the images aren't copied into this repo. Skin art © Blizzard Entertainment.
- **Hero portraits:** © Blizzard Entertainment

<sub>This is a fan project for friends. It isn't affiliated with or endorsed by Blizzard Entertainment.</sub>
