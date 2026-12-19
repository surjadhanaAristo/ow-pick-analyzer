// Scoring engine: rates a hero for a given map, side, rank and both team comps,
// and explains each part of the score in plain language.
// Works in the browser (ES module) and in Node for tests.

export const WEIGHTS = {
  rank: 1.0,      // points per win-rate point above/below 50% at the chosen rank
  map: 0.8,       // points per win-rate point this map adds vs the hero's all-maps rate
  counter: 0.45,  // points per counter-rating point, summed across enemies
  synergy: 0.35,  // points per duo win-rate point above 50%
  synergyCap: 4,  // duo bonus is capped so one popular duo partner can't dominate
  style: 3.0,     // max points for matching the team's play style
  side: 1.5,      // max points for the attack/defense rule of thumb
};

const SIDED_MODES = new Set(["Escort", "Hybrid"]);
const LABEL_TEXT = {
  "Wins the 1v1": "wins most 1v1 duels",
  "Team pressure": "puts pressure on the whole team in fights",
  "Mixed threat": "threatens in both duels and teamfights",
};

const MODE_NOTE = {
  Control: "Control points are small and fights never stop, which rewards brawling and sustain.",
  Escort: "Escort fights happen around the payload and tight chokepoints, so holding angles and breaking chokes both matter.",
  Hybrid: "Hybrid starts with a point capture and then turns into a payload push through chokes.",
  Push: "Push maps are long and open with lots of rotating, which rewards mobility and range.",
  Flashpoint: "Flashpoint points are spread far apart, so heroes who rotate fast and take quick fights do well.",
};
const STYLE_TEXT = {
  poke: "Poke means fighting from range and chipping enemies before they can engage.",
  rush: "Rush means walking in together and brawling up close.",
  dive: "Dive means jumping onto isolated targets, often the backline, all at once.",
};

const round1 = (x) => Math.round(x * 10) / 10;
const signed = (x) => (x > 0 ? "+" : "") + round1(x);

export function createEngine(data) {
  const hero = Object.fromEntries(data.heroes.map((h) => [h.id, h]));
  const map = Object.fromEntries(data.maps.map((m) => [m.id, m]));
  const name = (id) => hero[id]?.name ?? id;

  // counters[a][b] = [rating, label]: positive means b beats a.
  function statsMatchup(h, e) {
    const r = data.counters[h]?.[e];
    if (r) return { rating: -r[0], label: r[0] > 0 ? r[1] : data.counters[e]?.[h]?.[1] };
    const r2 = data.counters[e]?.[h];
    if (r2) return { rating: r2[0], label: r2[0] > 0 ? r2[1] : null };
    return { rating: 0, label: null };
  }
  // The wiki's written matchup rating for h vs e (> 0: h favored), from h's page or else e's page.
  function wikiMatchup(h, e) {
    const w = data.wiki?.[h]?.[e];
    if (w != null) return w;
    const w2 = data.wiki?.[e]?.[h];
    return w2 != null ? -w2 : null;
  }
  // Stats decide matchups. Where the wiki clearly says the opposite (strong vs weak), the two are averaged
  // and the result is marked disputed, so the site can say the sources disagree.
  function matchup(h, e) {
    const m = statsMatchup(h, e), w = wikiMatchup(h, e);
    if (w && m.rating && Math.sign(w) !== Math.sign(m.rating) && Math.abs(m.rating) >= 1) {
      const avg = (m.rating + w) / 2, rating = Math.sign(avg) * Math.round(Math.abs(avg) * 10) / 10; // symmetric for h vs e and e vs h
      return { rating, label: Math.sign(rating) === Math.sign(m.rating) ? m.label : null, disputed: { stats: m.rating, wiki: w } };
    }
    return m;
  }

  function duo(a, b) {
    const s = (data.synergies[a] || []).find(([id]) => id === b) || (data.synergies[b] || []).find(([id]) => id === a);
    return s ? s[1] : null;
  }

  function teamStyle(ids) {
    const styles = ids.map((id) => hero[id]?.style).filter(Boolean);
    if (!styles.length) return null;
    const avg = { poke: 0, rush: 0, dive: 0 };
    for (const s of styles) for (const k in avg) avg[k] += s[k] / styles.length;
    return avg;
  }
  const lean = (s) => Object.entries(s).sort((a, b) => b[1] - a[1])[0][0];

  /**
   * Score one hero.
   * ctx: { rank: "Gold", mapId: "kings-row", side: "attack"|"defense"|null, allies: [ids], enemies: [ids] }
   * Returns { heroId, score, factors: [{ key, points, tone, text }] }
   */
  function scoreHero(heroId, ctx) {
    const h = hero[heroId];
    const factors = [];
    // Each factor has a short bold headline plus detail bullets. `text` keeps a one-line version.
    const add = (key, points, headline, details = []) =>
      factors.push({ key, points: round1(points), tone: points > 0.5 ? "good" : points < -0.5 ? "bad" : "neutral",
        headline, details, text: [headline + ".", ...details].join(" ").replace(/\*\*/g, "") });

    // 1. Strength at this rank
    const tierStats = data.stats.byTier[ctx.rank] || data.stats.byTier.All;
    const allStats = data.stats.byTier.All[heroId];
    const st = tierStats[heroId];
    if (st) {
      const rankLabel = ctx.rank === "All" ? "across all ranks" : `in ${ctx.rank}`;
      const d = st.win - 50;
      const headline = d >= 2 ? `Strong ${rankLabel}` : d >= 0.5 ? `Slightly above average ${rankLabel}` : d > -0.5 ? `About average ${rankLabel}` : d > -2 ? `Slightly below average ${rankLabel}` : `Struggles ${rankLabel}`;
      const details = [`Wins **${st.win}%** of games ${rankLabel}. 50% is even, so every point above or below it is a real edge or handicap.`];
      if (st.pick != null) details.push(`Picked in ${st.pick}% of games${st.ban ? ` and banned in ${st.ban}%` : ""}, so ${st.pick >= 10 ? "you'll see this hero often and the numbers are reliable" : st.pick >= 3 ? "there's a healthy sample behind the numbers" : "it's a niche pick and the win rate can swing more"}.`);
      const shift = st.win - allStats.win;
      if (ctx.rank !== "All" && Math.abs(shift) >= 1.5)
        details.push(`That's **${signed(shift)}** vs all ranks combined, likely because ${rankReason(h, shift, ctx.rank)}`);
      add("rank", d * WEIGHTS.rank, headline, details);
    }

    // 2. Map fit
    const m = map[ctx.mapId];
    const ms = data.stats.byMap[ctx.mapId]?.[heroId];
    if (m && ms && allStats) {
      const d = ms.win - allStats.win;
      const headline = d >= 2 ? `Great map for ${h.name}` : d >= 1 ? `Good map for ${h.name}` : d > -1 ? `The map barely matters here` : d > -2 ? `Weaker map for ${h.name}` : `Bad map for ${h.name}`;
      const details = [`**${ms.win}%** win rate on ${m.name} vs **${allStats.win}%** on all maps (${signed(d)}).`];
      if (Math.abs(d) >= 1 && MODE_NOTE[m.mode]) details.push(`${MODE_NOTE[m.mode]} ${styleNote(h, m.mode, d > 0)}`);
      add("map", d * WEIGHTS.map, headline, details);
    }

    // 3. Matchups vs the enemy team
    const ups = (ctx.enemies || []).filter(Boolean).map((e) => ({ e, ...matchup(heroId, e) }));
    if (ups.length) {
      const total = ups.reduce((s, u) => s + u.rating, 0);
      const good = ups.filter((u) => u.rating >= 1).sort((a, b) => b.rating - a.rating);
      const bad = ups.filter((u) => u.rating <= -1).sort((a, b) => a.rating - b.rating);
      const mixed = good.length && bad.length && Math.abs(total) < 3;
      const headline = mixed ? `Mixed matchups: beats ${name(good[0].e)}, loses to ${name(bad[0].e)}` : total >= 3 ? "Counters the enemy team" : total >= 1 ? "Slight edge in the matchups" : total > -1 ? "Even matchups overall" : total > -3 ? "Slightly countered by the enemy team" : "Hard countered by the enemy team";
      const details = [];
      for (const u of good) details.push(`**Strong into ${name(u.e)}** (${signed(u.rating)}): ${h.name} ${u.label ? (LABEL_TEXT[u.label] || u.label.toLowerCase()) + " in this matchup" : "has the upper hand here"}. ${matchupWhy(h, hero[u.e])}`);
      for (const u of bad) details.push(`**Weak into ${name(u.e)}** (${signed(u.rating)}): ${name(u.e)} ${u.label ? (LABEL_TEXT[u.label] || u.label.toLowerCase()) : "has the upper hand"}. ${matchupWhy(hero[u.e], h)} Play around them or let a teammate handle them.`);
      const even = ups.filter((u) => Math.abs(u.rating) < 1).map((u) => name(u.e));
      if (even.length) details.push(`Even against ${even.join(", ")}.`);
      add("counters", total * WEIGHTS.counter, headline, details);
    }

    // 4. Synergy with teammates
    const allies = (ctx.allies || []).filter((a) => a && a !== heroId);
    const duos = allies.map((a) => ({ a, win: duo(heroId, a) })).filter((d) => d.win !== null).sort((x, y) => y.win - x.win);
    if (duos.length) {
      const pts = Math.max(-WEIGHTS.synergyCap, Math.min(WEIGHTS.synergyCap, duos.reduce((s, d) => s + (d.win - 50), 0) * WEIGHTS.synergy));
      const top = duos[0];
      const headline = top.win >= 54 ? `Great duo with ${name(top.a)}` : top.win >= 52 ? `Pairs well with ${name(top.a)}` : "Small duo bonus with your team";
      const details = duos.map((d) => `**${name(d.a)}**: ${d.win}% win rate together${d.win >= 54 ? ", one of their best pairings" : d.win < 50 ? ", a bit below even" : ""}. ${duoReason(h, hero[d.a], d.win)}`);
      if (pts === WEIGHTS.synergyCap) details.push("Duo bonus is capped so one partner can't outweigh everything else.");
      add("synergy", pts, headline, details);
    }

    // 5. Play style fit with teammates
    const ts = teamStyle(allies);
    if (ts && h.style) {
      const k = lean(ts);
      const fit = (h.style[k] - 60) / 40; // -1.5 .. +1
      const headline = fit >= 0.5 ? `Fits your team's ${k} style` : fit >= 0 ? `Works with your team's ${k} style` : `Clashes with your team's ${k} style`;
      const details = [
        `Your team leans **${k}** on average (poke ${Math.round(ts.poke)}, rush ${Math.round(ts.rush)}, dive ${Math.round(ts.dive)}). ${STYLE_TEXT[k]}`,
        ...allies.filter((a) => hero[a]?.style).map((a) => { const st = hero[a].style, top = lean(st);
          return `**${name(a)}** brings poke ${st.poke} · rush ${st.rush} · dive ${st.dive}, so they mostly add **${top}**.`; }),
        `${h.name} rates **${h.style[k]}/100** for ${k}${fit < 0 ? `, and is better at ${lean(h.style)}, so they may end up fighting separately from the team` : ", so they can follow the team's plan"}.`,
      ];
      add("style", fit * WEIGHTS.style, headline, details);
    }

    // 6. Attack / defense rule of thumb (no public stats split by side)
    if (m && ctx.side && SIDED_MODES.has(m.mode) && h.style) {
      const s = h.style;
      const v = ctx.side === "defense" ? (s.poke - Math.max(s.dive, s.rush)) / 100 : (Math.max(s.dive, s.rush) - s.poke) / 100;
      if (Math.abs(v) >= 0.2) {
        const headline = ctx.side === "defense" ? (v > 0 ? "Good at holding on defense" : "Less suited to defense") : (v > 0 ? "Good at breaking a defense" : "Can stall on attack");
        const details = [ctx.side === "defense"
          ? (v > 0 ? `${h.name}'s poke can hold chokes and high ground while the attackers have to walk in.` : `On defense you need to hold space; ${h.name} prefers to engage rather than hold.`)
          : (v > 0 ? `${h.name}'s ${s.dive >= s.rush ? "dive" : "rush"} style helps break into a set-up defense.` : `${h.name}'s poke style can stall against a defense that is already set up.`),
          "This is a rule of thumb, since there are no public stats split by side."];
        add("side", v * WEIGHTS.side * 2, headline, details);
      }
    }

    const score = round1(factors.reduce((s, f) => s + f.points, 0));
    return { heroId, score, factors };
  }

  // A likely reason `w` beats `l`, from roles and play styles (the stat sites only give the rating).
  function matchupWhy(w, l) {
    if (!w?.style || !l?.style) return "";
    const s = w.style, t = l.style;
    if (s.dive >= 70 && l.role === "support" && t.dive < 60) return `Likely because ${w.name} can jump straight onto ${l.name}, who has low health and can't fight back well alone.`;
    if (s.dive >= 70 && t.dive < 50 && l.role !== "tank") return `Likely because ${w.name} can reach ${l.name} quickly and ${l.name} has little way to escape.`;
    if (s.poke >= 70 && t.poke < 50) return `Likely because ${w.name} can chip ${l.name} from range before ${l.name} gets close.`;
    if (s.rush >= 70 && t.poke >= 70 && t.rush < 50) return `Likely because ${w.name} closes the gap and fights up close, where ${l.name} is weakest.`;
    if (l.role === "tank" && w.role !== "tank") return `Likely because ${w.name}'s kit punishes big targets or shuts down ${l.name}'s main tool.`;
    if (t.dive >= 70 && w.style.rush >= 60) return `Likely because ${l.name} likes to dive in, and ${w.name} wins the close-range fight that follows.`;
    return "";
  }

  const DOES = { poke: "fights from range", rush: "brawls up close", dive: "jumps onto targets" };
  const WANTS = { poke: "hold an angle at range", rush: "walk in and brawl", dive: "dive the backline" };
  // A likely reason two heroes do well (or badly) together, from their roles and play styles.
  function duoReason(h, a, win) {
    if (!h?.style || !a?.style) return "";
    const kh = lean(h.style), ka = lean(a.style);
    const good = win >= 50;
    if (a.role === "support" && h.role !== "support" && good && a.style[kh] >= 60)
      return `Likely because ${a.name} can back up ${h.name} and keep them alive when they ${WANTS[kh]}.`;
    if (h.role === "support" && a.role !== "support" && good && h.style[ka] >= 60)
      return `Likely because ${h.name} can back up ${a.name} and keep them alive when they ${WANTS[ka]}.`;
    if (kh === ka) return good
      ? `Likely because you both like to ${WANTS[kh]}, so you take the same fights at the same time.`
      : `You both like to ${WANTS[kh]}, so the team can lack an answer when that plan doesn't work.`;
    return good
      ? `Likely because ${a.name} ${DOES[ka]} while ${h.name} ${DOES[kh]}, so you cover each other's weak spots.`
      : `Likely because ${h.name} wants to ${WANTS[kh]} while ${a.name} wants to ${WANTS[ka]}, so you often end up fighting apart.`;
  }

  function styleNote(h, mode, better) {
    const s = h.style;
    if (!s) return "";
    const k = lean(s);
    return better ? `${h.name}'s ${k} style is likely a good match for that.` : `${h.name}'s ${k} style likely has a harder time with that.`;
  }

  function rankReason(h, shift, rank) {
    const high = ["Master", "Grandmaster", "Diamond"].includes(rank);
    const better = shift > 0;
    const mech = h.role === "damage" || ["flanker", "sharpshooter", "initiator"].includes(h.subrole);
    if (high && better) return mech ? "skilled players get more out of this hero's aim and coordination." : "higher-rank teams use this hero's utility better.";
    if (high && !better) return "better players punish this hero's weaknesses more reliably.";
    if (!high && better) return "lower-rank players have a harder time dealing with this hero.";
    return mech ? "this hero needs precise aim or team coordination that is harder to pull off at this rank." : "this hero's value depends on teamwork that is less common at this rank.";
  }

  /** Rank every hero of a role (or from a pool) for the given context. */
  function rankHeroes(ctx, { role = null, pool = null } = {}) {
    // You can't pick a hero a teammate has, but you can mirror an enemy hero.
    const taken = new Set((ctx.allies || []).filter(Boolean));
    return data.heroes
      .filter((h) => (!role || h.role === role) && (!pool || pool.includes(h.id)) && !taken.has(h.id))
      .map((h) => scoreHero(h.id, ctx))
      .sort((a, b) => b.score - a.score);
  }

  /**
   * Grade a pick within a ranked list. Uses the better of two views:
   *  - gap: how far below the best pick it is, relative to best-vs-worst spread
   *  - place: where it lands in the list, scaled to how many options there were.
   *    #1 is always an S, #2 at least an A, #3 at least a B. With more options the bands widen:
   *    out of ~50 heroes (Ban phase) the top 4 are S or A, then B, C and D bands, and only the
   *    bottom third is an F. With 4 options the grades by place are S, A, B, C.
   */
  const GRADES = ["S", "A", "B", "C", "D", "F"];
  // Share of the list (by place) that reaches each grade, best to worst. F is the rest.
  const PLACE_BANDS = [0.06, 0.2, 0.4, 0.66];
  function placeGrade(idx, n) {
    if (idx === 0) return 0;
    if (idx === 1) return 1;
    for (let g = 0; g < PLACE_BANDS.length; g++) if (idx <= Math.max(g + 1, Math.ceil(n * PLACE_BANDS[g]))) return g + 1;
    return 5;
  }
  function gradeRanked(ranked, heroId) {
    const best = ranked[0], worst = ranked[ranked.length - 1];
    const idx = ranked.findIndex((r) => r.heroId === heroId);
    if (idx < 0) return "F";
    if (idx === 0 || ranked[idx].score >= best.score) return "S"; // the top answer
    const r = (best.score - ranked[idx].score) / Math.max(1, best.score - worst.score);
    const gapG = r <= 0.1 ? 1 : r <= 0.25 ? 2 : r <= 0.45 ? 3 : r <= 0.65 ? 4 : 5;
    return GRADES[Math.min(gapG, placeGrade(idx, ranked.length))];
  }

  /** Grade a pick against the best available pick of that role. */
  function gradePick(heroId, ctx, role) {
    const ranked = rankHeroes(ctx, { role });
    const best = ranked[0];
    const mine = ranked.find((r) => r.heroId === heroId) || scoreHero(heroId, ctx);
    const position = ranked.findIndex((r) => r.heroId === heroId) + 1;
    return { grade: gradeRanked(ranked, heroId), gap: round1(best.score - mine.score), position, of: ranked.length, mine, best: ranked.slice(0, 3) };
  }

  return { scoreHero, rankHeroes, gradePick, gradeRanked, matchup, matchupWhy, duoReason, duo, hero, map };
}
