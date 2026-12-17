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

const round1 = (x) => Math.round(x * 10) / 10;
const signed = (x) => (x > 0 ? "+" : "") + round1(x);

export function createEngine(data) {
  const hero = Object.fromEntries(data.heroes.map((h) => [h.id, h]));
  const map = Object.fromEntries(data.maps.map((m) => [m.id, m]));
  const name = (id) => hero[id]?.name ?? id;

  // counters[a][b] = [rating, label]: positive means b beats a.
  function matchup(h, e) {
    const r = data.counters[h]?.[e];
    if (r) return { rating: -r[0], label: r[0] > 0 ? r[1] : data.counters[e]?.[h]?.[1] };
    const r2 = data.counters[e]?.[h];
    if (r2) return { rating: r2[0], label: r2[0] > 0 ? r2[1] : null };
    return { rating: 0, label: null };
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
    const add = (key, points, text) =>
      factors.push({ key, points: round1(points), tone: points > 0.5 ? "good" : points < -0.5 ? "bad" : "neutral", text });

    // 1. Strength at this rank
    const tierStats = data.stats.byTier[ctx.rank] || data.stats.byTier.All;
    const allStats = data.stats.byTier.All[heroId];
    const st = tierStats[heroId];
    if (st) {
      const rankLabel = ctx.rank === "All" ? "across all ranks" : `in ${ctx.rank}`;
      let text = `${h.name} wins ${st.win}% of games ${rankLabel} (50% is average).`;
      const shift = st.win - allStats.win;
      if (ctx.rank !== "All" && Math.abs(shift) >= 1.5) {
        text += ` That is ${signed(shift)} points vs all ranks combined, likely because ${rankReason(h, shift, ctx.rank)}`;
      }
      add("rank", (st.win - 50) * WEIGHTS.rank, text);
    }

    // 2. Map fit
    const m = map[ctx.mapId];
    const ms = data.stats.byMap[ctx.mapId]?.[heroId];
    if (m && ms && allStats) {
      const d = ms.win - allStats.win;
      const text = Math.abs(d) < 1
        ? `Plays about the same on ${m.name} as on other maps.`
        : `${d > 0 ? "Better" : "Worse"} on ${m.name} than usual: ${ms.win}% win rate here vs ${allStats.win}% on all maps.`;
      add("map", d * WEIGHTS.map, text);
    }

    // 3. Matchups vs the enemy team
    const ups = (ctx.enemies || []).filter(Boolean).map((e) => ({ e, ...matchup(heroId, e) }));
    if (ups.length) {
      const total = ups.reduce((s, u) => s + u.rating, 0);
      const good = ups.filter((u) => u.rating >= 1.5).sort((a, b) => b.rating - a.rating);
      const bad = ups.filter((u) => u.rating <= -1.5).sort((a, b) => a.rating - b.rating);
      const parts = [];
      if (good.length) parts.push("Strong into " + good.slice(0, 3).map((u) => `${name(u.e)} (${signed(u.rating)}${u.label ? ", " + h.name + " " + (LABEL_TEXT[u.label] || u.label) : ""})`).join(", ") + ".");
      if (bad.length) parts.push("Weak into " + bad.slice(0, 3).map((u) => `${name(u.e)} (${signed(u.rating)}${u.label ? ", " + name(u.e) + " " + (LABEL_TEXT[u.label] || u.label) : ""})`).join(", ") + ".");
      if (!parts.length) parts.push("No big counters either way against this enemy team.");
      add("counters", total * WEIGHTS.counter, parts.join(" "));
    }

    // 4. Synergy with teammates
    const allies = (ctx.allies || []).filter((a) => a && a !== heroId);
    const duos = allies.map((a) => ({ a, win: duo(heroId, a) })).filter((d) => d.win !== null);
    if (duos.length) {
      const pts = Math.max(-WEIGHTS.synergyCap, Math.min(WEIGHTS.synergyCap, duos.reduce((s, d) => s + (d.win - 50), 0) * WEIGHTS.synergy));
      const strong = duos.filter((d) => d.win >= 52);
      const text = strong.length
        ? "Pairs well with " + strong.map((d) => `${name(d.a)} (${d.win}% win rate together)`).join(", ") + "."
        : "Only a small duo bonus with " + duos.map((d) => name(d.a)).join(", ") + ".";
      add("synergy", pts, text);
    }

    // 5. Play style fit with teammates
    const ts = teamStyle(allies);
    if (ts && h.style) {
      const k = lean(ts);
      const fit = (h.style[k] - 60) / 40; // -1.5 .. +1
      const text = fit >= 0
        ? `Your team leans ${k}, and ${h.name} fits a ${k} comp (${h.style[k]}/100).`
        : `Your team leans ${k}, but ${h.name} is a weak fit for ${k} (${h.style[k]}/100).`;
      add("style", fit * WEIGHTS.style, text);
    }

    // 6. Attack / defense rule of thumb (no public stats split by side)
    if (m && ctx.side && SIDED_MODES.has(m.mode) && h.style) {
      const s = h.style;
      const v = ctx.side === "defense" ? (s.poke - Math.max(s.dive, s.rush)) / 100 : (Math.max(s.dive, s.rush) - s.poke) / 100;
      if (Math.abs(v) >= 0.2) {
        const text = ctx.side === "defense"
          ? (v > 0 ? `On defense, ${h.name}'s poke can hold chokes and high ground.` : `On defense you need to hold space; ${h.name} prefers to engage rather than hold.`)
          : (v > 0 ? `On attack, ${h.name}'s ${s.dive >= s.rush ? "dive" : "rush"} style helps break into a set-up defense.` : `On attack, ${h.name}'s poke style can stall against a set-up defense.`);
        add("side", v * WEIGHTS.side * 2, text + " (rule of thumb, not stats)");
      }
    }

    const score = round1(factors.reduce((s, f) => s + f.points, 0));
    return { heroId, score, factors };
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

  /** Grade a pick against the best available pick of that role. */
  function gradePick(heroId, ctx, role) {
    const ranked = rankHeroes(ctx, { role });
    const best = ranked[0];
    const mine = ranked.find((r) => r.heroId === heroId) || scoreHero(heroId, ctx);
    const gap = best.score - mine.score;
    const position = ranked.findIndex((r) => r.heroId === heroId) + 1;
    const spread = Math.max(1, best.score - ranked[ranked.length - 1].score);
    const r = gap / spread;
    const grade = r <= 0.1 ? "A" : r <= 0.25 ? "B" : r <= 0.45 ? "C" : r <= 0.65 ? "D" : "F";
    return { grade, gap: round1(gap), position, of: ranked.length, mine, best: ranked.slice(0, 3) };
  }

  return { scoreHero, rankHeroes, gradePick, matchup, hero, map };
}
