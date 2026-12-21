// Scoring tests: run with `node --test tests/`. They load the real data files, so a weekly data refresh
// that breaks the rankings (missing stats, NaN scores, heroes dropping out) fails here before it ships.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createEngine, WEIGHTS } from "../engine.js";

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const data = read("ow-data.json");
data.wiki = read("wiki-matchups.json");
const E = createEngine(data);
const ROLES = ["tank", "damage", "support"];
const byRole = (r) => data.heroes.filter((h) => h.role === r).map((h) => h.id);
const SIDED = new Set(["Escort", "Hybrid"]);

// A fixed, repeatable spread of team comps (no Math.random, so a failure always reproduces).
function seeded(n) { let a = n >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function scenarios(count = 120) {
  const rand = seeded(42), pickOf = (arr) => arr[Math.floor(rand() * arr.length)];
  const team = (skip) => { const used = new Set(); return ["tank", "damage", "damage", "support", "support"].map((r, i) => {
    if (i === skip) return null; const id = pickOf(byRole(r).filter((x) => !used.has(x))); used.add(id); return id; }).filter(Boolean); };
  const out = [];
  for (let i = 0; i < count; i++) {
    const m = pickOf(data.maps), role = ROLES[i % 3];
    out.push({ role, ctx: { rank: pickOf(data.tiers.map((t) => t.id ?? t)), mapId: m.id, side: SIDED.has(m.mode) ? pickOf(["attack", "defense"]) : null,
      allies: team(role === "tank" ? 0 : role === "damage" ? 1 : 3), enemies: team(-1) } });
  }
  return out;
}

test("data has every role, map and hero the engine needs", () => {
  for (const r of ROLES) assert.ok(byRole(r).length >= 8, `too few ${r} heroes: ${byRole(r).length}`);
  assert.ok(data.maps.length >= 20, "maps missing");
  for (const m of data.maps) assert.ok(m.id && m.name && m.mode, `map incomplete: ${JSON.stringify(m)}`);
  const ids = new Set(data.heroes.map((h) => h.id));
  for (const h of data.heroes) assert.ok(h.name && ROLES.includes(h.role), `hero incomplete: ${h.id}`);
  const all = data.stats.byTier.All;
  const missing = data.heroes.filter((h) => !all?.[h.id]).map((h) => h.id);
  assert.ok(missing.length <= 2, `no All-ranks stats for: ${missing.join(", ")}`);
  for (const [a, row] of Object.entries(data.counters)) {
    assert.ok(ids.has(a), `counters list unknown hero ${a}`);
    for (const b of Object.keys(row)) assert.ok(ids.has(b), `counters ${a} list unknown hero ${b}`);
  }
});

test("every hero gets a finite score, and the score is the sum of its factors", () => {
  for (const { role, ctx } of scenarios(60)) {
    for (const id of byRole(role)) {
      const r = E.scoreHero(id, ctx);
      assert.ok(Number.isFinite(r.score), `${id} scored ${r.score}`);
      const sum = r.factors.reduce((s, f) => s + f.points, 0);
      assert.ok(Math.abs(sum - r.score) <= 0.06, `${id}: factors add to ${sum}, score is ${r.score}`);
      for (const f of r.factors) assert.ok(f.key && typeof f.headline === "string" && f.headline.length, `${id}: factor without a reason`);
    }
  }
});

test("rankHeroes lists every hero of the role, best first, without teammates", () => {
  for (const { role, ctx } of scenarios()) {
    const ranked = E.rankHeroes(ctx, { role });
    const expected = byRole(role).filter((id) => !ctx.allies.includes(id));
    assert.deepEqual(new Set(ranked.map((r) => r.heroId)), new Set(expected));
    for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1].score >= ranked[i].score, "not sorted best first");
  }
});

test("grades: the top pick is S, second at least A, and the bottom pick is never S or A", () => {
  for (const { role, ctx } of scenarios()) {
    const ranked = E.rankHeroes(ctx, { role });
    assert.equal(E.gradeRanked(ranked, ranked[0].heroId), "S");
    assert.ok("SA".includes(E.gradeRanked(ranked, ranked[1].heroId)));
    if (ranked.at(-1).score < ranked[0].score) assert.ok(!"SA".includes(E.gradeRanked(ranked, ranked.at(-1).heroId)));
    assert.equal(E.gradeRanked(ranked, "not-a-hero"), "F");
  }
});

test("rankings aren't flat: the best and worst pick differ, and no single factor dominates every round", () => {
  const tops = new Map();
  for (const { role, ctx } of scenarios()) {
    const ranked = E.rankHeroes(ctx, { role });
    assert.ok(ranked[0].score - ranked.at(-1).score >= 1, "every hero scored about the same");
    tops.set(ranked[0].heroId, (tops.get(ranked[0].heroId) || 0) + 1);
  }
  const most = Math.max(...tops.values());
  assert.ok(most <= 120 * 0.4, `one hero is the top pick in ${most} of 120 rounds`);
  assert.ok(tops.size >= 10, `only ${tops.size} different heroes ever come out on top`);
});

test("matchups are mirror images and stay in a sane range", () => {
  const ids = data.heroes.map((h) => h.id);
  for (const a of ids) for (const b of ids) {
    if (a === b) continue;
    const ab = E.matchup(a, b).rating, ba = E.matchup(b, a).rating;
    assert.ok(Number.isFinite(ab), `${a} vs ${b}: ${ab}`);
    assert.ok(Math.abs(ab + ba) <= 0.11, `${a} vs ${b} is ${ab} but ${b} vs ${a} is ${ba}`);
    assert.ok(Math.abs(ab) <= 40, `${a} vs ${b} is ${ab}`);
  }
});

test("duo values are win rates and scoring weights are unchanged by accident", () => {
  for (const a of byRole("support")) for (const b of byRole("tank")) {
    const w = E.duo(a, b);
    assert.ok(w === null || (w > 30 && w < 70), `${a}+${b}: ${w}`);
  }
  assert.deepEqual(Object.keys(WEIGHTS).sort(), ["counter", "map", "rank", "side", "style", "synergy", "synergyCap"]);
});
