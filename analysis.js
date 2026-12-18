// Pool analysis: map coverage, threats, bans, style coverage and the best hero to add.
// Pure functions so they can be tested outside the browser.

const STYLES = ["poke", "rush", "dive"];

export function analyzePool(E, data, poolIds, role, rank = "All", { priority = [] } = {}) {
  const pool = poolIds.filter((id) => E.hero[id]?.role === role);
  const roleHeroes = data.heroes.filter((h) => h.role === role).map((h) => h.id);
  const tier = data.stats.byTier[rank] || data.stats.byTier.All;
  const pickRate = (id) => tier[id]?.pick ?? 0;
  if (!pool.length) return { role, pool, empty: true };

  // Neutral map score: rank strength + map fit (no teams, no side).
  const mapScore = (id, mapId) => E.scoreHero(id, { rank, mapId, side: null, allies: [], enemies: [] }).score;

  // 1. Map coverage
  const maps = data.maps.map((m) => {
    const scores = roleHeroes.map((id) => ({ id, s: mapScore(id, m.id) })).sort((a, b) => b.s - a.s);
    const mine = scores.filter((x) => pool.includes(x.id));
    const best = mine[0];
    const top = scores[0];
    const gap = top.s - best.s;
    const grade = gap <= 1 ? "A" : gap <= 3 ? "B" : gap <= 5 ? "C" : gap <= 8 ? "D" : "F";
    return { mapId: m.id, mode: m.mode, best: best.id, score: best.s, top: top.id, topScore: top.s, gap, grade };
  });
  const modes = data.modes.map((mode) => {
    const ms = maps.filter((m) => m.mode === mode);
    const avgGap = ms.reduce((s, m) => s + m.gap, 0) / ms.length;
    return { mode, avgGap, grade: avgGap <= 1 ? "A" : avgGap <= 3 ? "B" : avgGap <= 5 ? "C" : avgGap <= 8 ? "D" : "F" };
  });

  // 2. Matchups vs every possible enemy
  const bestAnswer = (e, ids) => ids.reduce((b, id) => {
    const r = id === e ? 0 : E.matchup(id, e).rating;
    return r > b.r ? { id, r } : b;
  }, { id: null, r: -Infinity });
  const enemies = data.heroes.map((h) => h.id);
  const answers = Object.fromEntries(enemies.map((e) => [e, bestAnswer(e, pool)]));
  const threats = enemies
    .filter((e) => answers[e].r <= -1)
    .map((e) => ({ id: e, best: answers[e].id, rating: answers[e].r, pick: pickRate(e), weight: -answers[e].r * pickRate(e) }))
    .sort((a, b) => b.weight - a.weight);

  // 3. Ban helper: enemies that beat most of your pool and are picked often.
  // Priority heroes (the ones you most want to play) count three times, and a hero who
  // counters one of them gets a big boost, so the list protects them first.
  const prio = pool.filter((id) => priority.includes(id));
  const w = (id) => (prio.includes(id) ? 3 : 1);
  const wsum = pool.reduce((s, id) => s + w(id), 0);
  const bans = enemies
    .filter((e) => !pool.includes(e))
    .map((e) => {
      const rs = pool.map((id) => ({ id, r: E.matchup(id, e).rating }));
      const beaten = rs.filter((x) => x.r <= -1).length;
      const avg = rs.reduce((s, x) => s + Math.max(0, -x.r) * w(x.id), 0) / wsum;
      const hits = rs.filter((x) => prio.includes(x.id) && x.r <= -1).sort((a, b) => a.r - b.r).map((x) => ({ id: x.id, r: x.r }));
      const boost = 1 + hits.reduce((s, x) => s + Math.min(3, -x.r) * 0.5, 0);
      return { id: e, beaten, of: pool.length, avg, pick: pickRate(e), banRate: tier[e]?.ban ?? 0, protects: hits, weight: avg * pickRate(e) * boost };
    })
    .filter((b) => b.avg > 0.5 || b.protects.length)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5);

  // 4. Play style coverage
  const style = Object.fromEntries(STYLES.map((k) => [k, Math.max(...pool.map((id) => E.hero[id].style?.[k] ?? 0))]));

  // 5. Best hero to add
  const suggestions = roleHeroes
    .filter((id) => !pool.includes(id))
    .map((c) => {
      const mapGains = maps.map((m) => ({ mapId: m.mapId, g: Math.max(0, mapScore(c, m.mapId) - m.score) })).sort((a, b) => b.g - a.g);
      const mapGain = mapGains.reduce((s, x) => s + x.g, 0) / maps.length;
      const covers = threats
        .map((t) => ({ id: t.id, r: E.matchup(c, t.id).rating, before: t.rating, pick: t.pick }))
        .filter((x) => x.r >= 1)
        .sort((a, b) => (b.r - b.before) * b.pick - (a.r - a.before) * a.pick);
      const threatGain = covers.reduce((s, x) => s + (x.r - x.before) * x.pick, 0) / 100;
      const styleFill = STYLES.map((k) => ({ k, g: Math.max(0, (E.hero[c].style?.[k] ?? 0) - style[k]) })).filter((x) => x.g >= 30);
      const styleGain = styleFill.reduce((s, x) => s + x.g, 0) / 100;
      const total = mapGain * 1.0 + threatGain * 1.2 + styleGain * 1.0;
      return { id: c, total, mapGain, threatGain, styleGain, mapsImproved: mapGains.filter((x) => x.g >= 2).slice(0, 3), covers: covers.slice(0, 3), styleFill };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);

  const coverage = maps.filter((m) => m.grade === "A" || m.grade === "B").length;
  return { role, pool, priority: prio, maps, modes, threats: threats.slice(0, 6), threatCount: threats.length, bans, style, suggestions, coverage };
}
