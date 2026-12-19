// Ranks a hero's perks with rules of thumb. There are no public perk pick or win rates, so this reads each
// perk's wiki description, tags what it does (more damage, self-healing, mobility, crowd control...), and
// weighs those tags by the hero's role and play style, then by the enemy team, your team and the map.
// It's a guide to the usual reasoning, not a stat.

const TAGS = {
  damage: { rx: /damage|attack speed|crit|headshot|pierc|bleed|ammo|reload|fire rate|explod|burn|deals? \d+|spread|poison|darts?\b/i, label: "more damage" },
  sustain: { rx: /overhealth|\bshields?\b|regenerat|damage reduction|damage taken|lifesteal|life steal|armor|max(imum)? health|bonus health|temporary health|heals? (her|him|them)self|heal (yourself|you)|heals? \d+ health|heal (for|when)|heals? when/i, label: "staying alive" },
  team: { rx: /all(y|ies)|teammates?|nearby friendly|your team/i, label: "helping teammates" },
  mobility: { rx: /movement speed|move faster|move speed|jump|dash|leap|glide|hover|\bfly|flight|blink|teleport|slide|grappl|wall ?ride|sprint|speed boost/i, label: "mobility" },
  cc: { rx: /slow|stun|knock|hack|sleep|root|pull|hinder|freez|immobil|lift|suspend/i, label: "crowd control" },
  cooldown: { rx: /cooldown|refund|reset|additional charge|extra charge|gains? (an? )?(additional|extra|\d+) charges?|restores? \d+ \w+ charges?|is now active|remains active|lasts? longer|duration/i, label: "more ability uptime" },
  range: { rx: /range|farther|further|projectile speed|travels|radius|distance/i, label: "range" },
  area: { rx: /nearby enemies|explod|explosion|radius|area|splash|bounce|split|ricochet|chain|all enemies|multiple/i, label: "hitting groups" },
  pierce: { rx: /pierc|through barriers?|ignores? barriers?|destroys? barriers?|barrier damage/i, label: "beating barriers" },
};

const ROLE_W = {
  tank: { sustain: 3, cc: 2, damage: 1.5, mobility: 1.5, cooldown: 1.5, team: 1.5, range: 1, area: 1.5, pierce: 1 },
  damage: { damage: 3, mobility: 2, sustain: 1.5, cooldown: 1.5, cc: 1.5, range: 1.5, area: 1.5, team: 0.5, pierce: 1.5 },
  support: { team: 3, sustain: 2, mobility: 1.5, cooldown: 1.5, damage: 1, cc: 1.5, range: 1.5, area: 1, pierce: 0.5 },
};
const ROLE_WHY = { tank: "a tank's job is to stay alive in front and control space", damage: "a damage hero's job is to get kills", support: "a support's job is to keep the team up" };

const ANTIHEAL = new Set(["ana", "junker-queen"]);
const BARRIER = new Set(["reinhardt", "sigma", "winston", "ramattra", "brigitte", "symmetra"]);
const FLIERS = new Set(["pharah", "echo", "mercy", "juno"]);

export function perkTags(p, role, heroName = "") {
  const text = `${p.name}. ${p.desc}`;
  const selfRx = new RegExp(`(her|him|them)self|yourself|\\bself\\b${heroName ? `|${heroName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} (gains|heals|regains)` : ""}`, "i");
  // Phrases that mention damage without adding any.
  const forDamage = text.replace(/(\d+% )?reduced damage|damage reduction|damage (boost|taken|absorbed)|reduc\w+ \w* ?damage/gi, "");
  const out = Object.keys(TAGS).filter((k) => TAGS[k].rx.test(k === "damage" ? forDamage : text));
  // A support's healing reaches teammates unless the perk says it's for themselves.
  if (role === "support" && /heal/i.test(text) && !selfRx.test(text) && !out.includes("team")) out.push("team");
  // Healing allies is team play, not staying alive yourself.
  if (out.includes("sustain") && out.includes("team") && !selfRx.test(text)) out.splice(out.indexOf("sustain"), 1);
  if (out.includes("pierce") && out.includes("damage")) out.splice(out.indexOf("damage"), 1);
  return out.slice(0, 3);
}

const names = (E, ids) => {
  const n = ids.map((id) => E.hero[id]?.name).filter(Boolean);
  return n.length <= 2 ? n.join(" and ") : n.slice(0, -1).join(", ") + " and " + n.at(-1);
};

/**
 * ctx: { enemies: [ids], allies: [ids], map: map object or null, traits: map traits or null }.
 * Returns { minor: [...], major: [...] }, best first. Each entry: { perk, score, tags, reasons: [markdown] }.
 */
export function rankPerks(E, perkData, heroId, ctx = {}) {
  const h = E.hero[heroId], set = perkData?.heroes?.[heroId];
  if (!h || !set) return null;
  const s = h.style || {};
  const w = { ...ROLE_W[h.role] };
  if (s.dive >= 80) w.mobility += 1;
  if (s.poke >= 80) w.range += 1;
  if (s.rush >= 80) { w.sustain += 1; w.area += 0.5; }
  const enemies = (ctx.enemies || []).filter((id) => E.hero[id]);
  const allies = (ctx.allies || []).filter((id) => E.hero[id] && id !== heroId);
  const t = ctx.traits;
  const divers = enemies.filter((id) => ["flanker", "initiator"].includes(E.hero[id].subrole));
  const pokers = enemies.filter((id) => { const e = E.hero[id]; return e.subrole === "sharpshooter" || (e.role !== "support" && (e.style?.poke ?? 0) >= 90); });
  const anti = enemies.filter((id) => ANTIHEAL.has(id));
  const walls = enemies.filter((id) => BARRIER.has(id));
  const fliers = enemies.filter((id) => FLIERS.has(id));
  // [tag, points, reason] for each thing in the context that makes a kind of perk better or worse.
  const ctxRules = [];
  if (divers.length) ctxRules.push(["sustain", 0.8 * divers.length, `${names(E, divers)} ${divers.length > 1 ? "dive" : "dives"} ${h.name}, so staying alive matters more`],
    ["cc", 0.6 * divers.length, `crowd control stops divers like ${names(E, divers.slice(0, 2))}`],
    ["mobility", 0.3 * divers.length, `an escape helps against ${names(E, divers.slice(0, 2))}`]);
  if (pokers.length) ctxRules.push(["mobility", 0.5 * pokers.length, `${names(E, pokers)} ${pokers.length > 1 ? "poke" : "pokes"} from range, so getting into or out of their lanes fast helps`],
    ["range", 0.5 * pokers.length, `more range helps trade with ${names(E, pokers.slice(0, 2))}`],
    ["sustain", 0.3 * pokers.length, `healing off chip damage from ${names(E, pokers.slice(0, 2))}`]);
  if (anti.length) ctxRules.push(["sustain", -0.8 * anti.length, `${names(E, anti)} can stop healing, which weakens healing perks`]);
  if (walls.length) ctxRules.push(["pierce", 1.5, `${names(E, walls)} ${walls.length > 1 ? "use" : "uses"} a barrier or block, and this gets past it`],
    ["area", 0.5, `splash damage still hits behind ${names(E, walls)}'s cover`]);
  if (fliers.length) ctxRules.push(["range", 0.7 * fliers.length, `${names(E, fliers)} ${fliers.length > 1 ? "fly" : "flies"}, so more range helps reach them`]);
  if (allies.length) ctxRules.push(["team", 0.2 * allies.length, `more teammates get the bonus`]);
  if (t) {
    if (t.sight === 3) ctxRules.push(["range", 1, `${ctx.map?.name || "this map"} has long sightlines`]);
    if (t.sight === 1) ctxRules.push(["area", 0.5, `${ctx.map?.name || "this map"} is tight, so fights bunch up`]);
    if (t.flank === 3) ctxRules.push(["mobility", 0.7, `${ctx.map?.name || "this map"} has lots of flank routes`]);
    if (t.high === 3) ctxRules.push(["mobility", 0.7, `${ctx.map?.name || "this map"} has high ground worth reaching`]);
    if (t.choke === 3) ctxRules.push(["area", 1, `${ctx.map?.name || "this map"} funnels fights through chokes`], ["cc", 0.5, `crowd control is strong in ${ctx.map?.name || "this map"}'s chokes`]);
  }
  const score = (p) => {
    const tags = perkTags(p, h.role, h.name);
    const parts = [];
    tags.forEach((tg) => parts.push({ pts: w[tg] ?? 1, base: true, tg }));
    ctxRules.forEach(([tg, pts, why]) => { if (tags.includes(tg)) parts.push({ pts, why, tg }); });
    if (!tags.length) parts.push({ pts: 1, why: `a niche effect that depends on how you play ${h.name}`, base: true });
    const total = Math.round(parts.reduce((a, x) => a + x.pts, 0) * 10) / 10;
    return { perk: p, score: total, tags, parts };
  };
  const rank = (list) => {
    const r = list.map(score).sort((a, b) => b.score - a.score);
    r.forEach((x, i) => {
      const other = r[i === 0 ? 1 : 0];
      const base = x.parts.filter((y) => y.base && y.tg).sort((a, b) => b.pts - a.pts).map((y) => TAGS[y.tg].label);
      const plus = x.parts.filter((y) => !y.base && y.pts > 0).sort((a, b) => b.pts - a.pts);
      const minus = x.parts.filter((y) => y.pts < 0);
      x.reasons = [base.length ? `Gives **${andList(base)}**, which ${base.length > 1 ? "suit" : "suits"} ${h.name}: ${ROLE_WHY[h.role]}.` : cap(x.parts[0].why) + ".",
        ...plus.slice(0, 2).map((y) => cap(y.why) + "."), ...minus.map((y) => cap(y.why) + ".")];
      if (other) x.vs = i === 0 ? `Beats **${other.perk.name}** by ${round1(x.score - other.score)} here.` : `**${other.perk.name}** is ${round1(other.score - x.score)} better here.`;
    });
    return r;
  };
  return { minor: rank(set.minor), major: rank(set.major), source: set.source };
}
const andList = (a) => (a.length <= 2 ? a.join(" and ") : a.slice(0, -1).join(", ") + " and " + a.at(-1));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const round1 = (x) => Math.round(x * 10) / 10;
