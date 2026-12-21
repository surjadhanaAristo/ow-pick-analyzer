<div align="center">

<img src="icons/icon-192.png" width="96" alt="Pickwise icon">

# Pickwise

**Pick the right Overwatch hero for the map and both team comps, and see exactly why.**

[![Open the site](https://img.shields.io/badge/▶_open_the_site-ffb26b?style=for-the-badge&labelColor=1a1316)](https://surjadhanaaristo.github.io/ow-pick-analyzer/)
[![Weekly data refresh](https://img.shields.io/github/actions/workflow/status/surjadhanaAristo/ow-pick-analyzer/refresh-data.yml?label=weekly%20data&style=for-the-badge&labelColor=1a1316&color=9ee6a8)](../../actions/workflows/refresh-data.yml)
![Overwatch 5v5](https://img.shields.io/badge/overwatch-5v5-ff8fa3?style=for-the-badge&labelColor=1a1316)
![No build step](https://img.shields.io/badge/no_build_step-plain_JS-8ec5ff?style=for-the-badge&labelColor=1a1316)

<img src="docs/custom.jpg" width="860" alt="Custom mode: both teams set, with the best perks for the top pick">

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
You get a random map and teams, and you pick the best hero from your pool (set right in the Challenge tab). Rounds give points and build streaks, and each finished run reviews the picks you missed. Modes:
- **Endless**: untimed rounds, as many as you like
- **Timed pick** and **Timed ban**: 15 seconds per round
- **Ban phase**: ban the hero who would hurt your team most
- **Map vote**: vote for the best map for your hero, and see why each map fits or doesn't
- **Perk pick**: choose the minor and major perk that fit the comps
- **Infinite**: every hero, and the run ends at your first pick below B
- **Practice my misses**: rounds you graded B or lower come back as they were, until you get an A or S
- **Swap rounds**: the enemy swaps in a counter to you, and you decide whether to stay or switch
- **Hero drills**: pick the hero you main; each round you decide whether to stay on them or swap
- **Counter quiz**: one enemy hero, four of your role; who wins that matchup?
- **Friend match**: 5 rounds you can send as a link; your friend plays the same ones and sees your score
- **Skins**: guess the hero from a cropped skin
- **Daily**: the same 5 rounds for everyone, so you can compare scores with friends, with a streak and a 5-week calendar

The Daily tab also has a **Weekly** challenge (5 rounds, mixed roles, Hard) with its own board. Challenge modes add up to a **skill rating** and unlock **achievements**. Custom has **Duo picks** for when you queue with a friend. **Settings** (gear icon) has a light theme, larger text, high contrast, and French, Spanish and Portuguese menus.

Press 1–9 or type a hero's name to pick from the keyboard. Endless gives you one hint per run, and **Weak spots** shows your average grade by map type, side, role and enemy comp.

</td>
</tr>
<tr>
<td valign="top">

### 📊 Pool report
Shows your pool's map coverage, the threats you have no answer for, who to ban, and the best hero to learn next. Click an icon to remove a hero from the pool or add a suggested one. Double-click (or double-tap) a hero to mark them as a priority ★: ban suggestions protect them first.

### 🗺️ Maps
The top 3 heroes for each map and role, with tips for playing each of them on that map. Switch to "Only my pool" to see who to play from your own pool.

</td>
<td valign="top">

### 🦸 Heroes
Each hero has a page with:
- win rate by rank, best and worst maps, counters and duos
- **how to play** them: their job, play style, key tools and abilities
- **head-to-head** against any hero: who wins, why (from both kits), and how to fight back

There's also a side-by-side **compare** and a **patch changes** view that shows who's rising or falling each week.

**Best perks** show up on each hero page (overall), in Compare (for that matchup) and in Custom (for the current comps). There are no public perk win rates, so they're ranked by rules of thumb from what each perk does.

### 🔎 Review
Upload a scoreboard screenshot after a match, tap each hero icon to read it (you can fix any hero), pick the map, and see how your pick rated against the current meta for those teams. It can't pull matches by BattleTag: Blizzard has no public match history API, and your career profile only shows totals.

</td>
</tr>
</table>

<div align="center">
<img src="docs/challenge.jpg" width="49%" alt="Challenge mode: a graded pick with its reasons">
<img src="docs/hero.jpg" width="49%" alt="Hero page">
<br>
<img src="docs/maps.jpg" width="49%" alt="Maps tab: best heroes for each map">
<img src="docs/review.jpg" width="49%" alt="Review: rating a pick from a finished match">
<br>
<img src="docs/skins.jpg" width="49%" alt="Skins mode: guess the hero from a cropped skin">
<img src="docs/phone.jpg" width="200" alt="Game plan on a phone">
</div>

> 📱 **Install it like an app:** tap the ⤓ button in the header. On iPhone, use Safari's Share menu and then **Add to Home Screen**. Once installed, it opens full screen and works offline.

> 👥 **Accounts and the daily board:** Signing in is optional. When you're signed in, your pools, priority stars, history, Infinite bests, today's dailies and your board name are saved to your account and merged across devices. Finishing a daily posts your score to **Today's board**; set a name and a **friend group code** in the account menu (or press "New code" and share it) to see your group's board.

---

## 🧮 How picks are scored

`engine.js` adds up six factors. Each one comes with a plain-language reason.

| Factor | Source | What it means |
|---|---|---|
| **Rank** | Blizzard official stats | Win rate at your rank (50% is even) |
| **Map** | Blizzard official stats | How the hero does on this map compared with all maps |
| **Matchups** | Counterwatch, checked against the Overwatch Wiki | Counter ratings against each enemy. Where the wiki rates a matchup the opposite way, the two are averaged and the hero page says the sources disagree |
| **Duos** | Counterwatch | Win rate when paired with each teammate (capped) |
| **Comp** | Counterwatch | Fit with your team's poke, rush or dive style |
| **Side** | Rule of thumb | Attack or defense lean on Escort and Hybrid maps |

Grades compare your pick with the best option and scale with how many options there were. The top answer is always an **S**, #2 at least an **A** and #3 at least a **B**. With more options the bands widen: out of the ~45 heroes in a Ban phase, the top 4 are S or A, and only the bottom third is an F. A pick close to the best on score can grade higher than its place.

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

### Accounts (optional)

Sign-in is off until `config.js` has a Supabase project. The one-time setup, including the `dev` role for the Daily answers tool, is in [supabase/README.md](supabase/README.md).

## ✅ Smoke test

Every pull request runs `tests/smoke.mjs` (GitHub Actions, `.github/workflows/smoke.yml`): it opens every tab, every Challenge mode and every Daily mode at desktop and phone size, makes a pick, and fails on any page error or missing result. To run it locally:

```bash
npm install --no-save playwright && npx playwright install chromium
python3 -m http.server 8765 & node tests/smoke.mjs
```

## 🙏 Credits

- **Win, pick and ban rates:** [Blizzard's hero stats](https://overwatch.blizzard.com/en-us/rates/)
- **Counters, synergies and play styles:** [Counterwatch](https://www.counterwatch.gg/). Their terms allow personal, non-commercial use only.
- **Abilities, matchup tips and map art:** the [Overwatch Wiki](https://overwatch.fandom.com/), [CC BY-SA 3.0](https://www.fandom.com/licensing). The tips in `data/guides/` are shared under the same license.
- **Skin list and skin images (Skins tab):** the [Overwatch Wiki](https://overwatch.fandom.com/wiki/Skins). `scripts/fetch_skins.py` saves skin names and links to the wiki's image host in `data/skins.json`; the images aren't copied into this repo. Skin art © Blizzard Entertainment.
- **Hero portraits:** © Blizzard Entertainment

<sub>This is a fan project for friends. It isn't affiliated with or endorsed by Blizzard Entertainment.</sub>
