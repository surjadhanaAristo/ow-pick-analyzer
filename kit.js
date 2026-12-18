// Reads a hero's kit from their wiki ability list (data/guides/<id>.json) and turns it into plain-English
// reasons: who beats whom and why, how to play a hero on a map, and what their job is.
// Everything here is a rule of thumb built from ability descriptions, roles and play styles, not stats.

const RX = {
  mobility: /\b(dash|teleport|blink|leap|jump|fly|flies|boosters|grappl|glide|slide|roll|wall|charge forward|warp|translocat|sprint|move faster|movement speed|swing|skate|burrow|recall|travel)/i,
  flight: /\b(fly|flies|hover|flight|airborne|glide|soar)/i,
  cc: /\b(sleep|stun|knock|hinder|hack\w* (an |nearby )?enem|hacking them|freez|root|pull|immobili|slow|smash|lasso|suspend|lift)/i,
  antiheal: /(prevent\w* heal|anti-heal|reduc\w* (their )?heal|cannot be healed|block\w* heal)/i,
  barrier: /\bbarrier\b/i,
  block: /\b(deflect|absorb|matrix|reflect|block (projectiles|incoming)|consume)/i,
  heal: /\b(heal|heals|healing|healed)\b/i,
  stealth: /\b(stealth|invisib)/i,
};
const WEAPON_RX = {
  projectile: /projectile|rockets?(?!\s*hammer)|grenade|missile|explosive|shuriken|arrow|launcher|\borbs?\b|bomb|\bballs?\b|bolt|nail|spike/i,
  beam: /\bbeam\b|electric|tesla|stream|laser|tether/i,
  hitscan: /rifle|revolver|pistol|automatic|hitscan|accurate|shotgun|scatter|pellet|\bgun\b|cannons/i,
  melee: /melee|rocket hammer|blade|punch|claw|sword|\baxe\b|katana|fist/i,
  short: /short-range|frontal-cone|spread|close range|melee|shotgun|cone|scatter|hammer|blade|punch/i,
  long: /long-range|sniper|scope|zoom|rifle|long range/i,
};

/** Kit summary: { tags: { mobility: [names], ... }, weapon: { projectile, beam, ... }, weaponName } */
export function readKit(guide) {
  const tags = {};
  const weapon = {};
  let weaponName = "";
  for (const ab of guide?.abilities || []) {
    const text = `${ab.name}. ${ab.desc}`;
    const isWeapon = /weapon/i.test(ab.type);
    const isUlt = /ultimate/i.test(ab.type);
    if (isWeapon) {
      if (!weaponName && !/alt fire|ads|zoom/i.test(ab.name)) weaponName = ab.name;
      for (const [k, rx] of Object.entries(WEAPON_RX)) if (rx.test(text)) weapon[k] = true;
      if (weapon.projectile && /hitscan/i.test(text)) weapon.hitscan = true;
      continue;
    }
    for (const [k, rx] of Object.entries(RX)) {
      if (!rx.test(text)) continue;
      if (k === "barrier" && /destroy\w* barrier|through barrier/i.test(text)) continue;
      if (k === "cc" && !/enem|target|opponent/i.test(text)) continue; // crowd control has to hit enemies
      if (k === "heal" && RX.antiheal.test(text) && !/heals? (allies|an ally|you)|healing (to|on) allies|increases healing on allies/i.test(text)) continue;
      (tags[k] ||= []).push({ name: ab.name, ult: isUlt, passive: /passive/i.test(ab.type) });
    }
  }
  // Prefer regular abilities over ultimates when naming a tool.
  // Ultimates are kept separately: matchups are about what a hero can do every fight.
  for (const k in tags) { tags[k] = tags[k].filter((t) => !t.ult).sort((a, b) => a.passive - b.passive); if (!tags[k].length) delete tags[k]; }
  if (weapon.projectile && weapon.hitscan && !/hitscan/i.test(JSON.stringify(guide?.abilities || ""))) delete weapon.hitscan;
  return { tags, weapon, weaponName: weaponName || "main weapon", known: !!guide?.abilities?.length };
}
const tool = (k, key) => k.tags[key]?.[0]?.name;
const has = (k, key) => !!k.tags[key]?.length;

// Reasons W has the edge over L, from their kits (most specific first).
function edges(W, L, kW, kL) {
  const out = [];
  const add = (t) => { if (t && !out.includes(t)) out.push(t); };
  if (has(kW, "cc") && has(kL, "mobility"))
    add(`${W.name}'s **${tool(kW, "cc")}** can catch ${L.name} mid-fight, and ${L.name} relies on **${tool(kL, "mobility")}** to get in and out.`);
  if (has(kW, "antiheal") && (L.role === "support" || has(kL, "heal")))
    add(`**${tool(kW, "antiheal")}** stops ${L.name} from being healed${L.role === "support" ? " and shuts off their own healing for a moment" : ""}.`);
  // Deflect sends back bullets too; other blocks (Defense Matrix, Kinetic Grasp...) only stop projectiles.
  const deflects = (k) => /deflect/i.test(tool(k, "block") || "");
  if (has(kW, "block") && !kL.weapon.beam && !kL.weapon.melee && (kL.weapon.projectile || (deflects(kW) && kL.weapon.hitscan)))
    add(`**${tool(kW, "block")}** can stop ${L.name}'s **${kL.weaponName}**${deflects(kW) ? " and send it back" : ", which fires projectiles"}.`);
  if (has(kL, "block") && (deflects(kL) ? (kW.weapon.beam || kW.weapon.melee) : (!kW.weapon.projectile && (kW.weapon.beam || kW.weapon.hitscan || kW.weapon.melee))))
    add(`${W.name}'s **${kW.weaponName}** ${deflects(kL) ? "can't be deflected" : "doesn't fire projectiles"}, so ${L.name}'s **${tool(kL, "block")}** doesn't stop it.`);
  if ((kW.weapon.hitscan || kW.weapon.long || kW.weapon.beam) && has(kL, "flight") && !has(kW, "flight"))
    add(`${W.name} can hit ${L.name} in the air with **${kW.weaponName}**, where ${L.name} has no cover.`);
  if (kW.weapon.beam && has(kL, "mobility") && !kL.weapon.long)
    add(`${W.name}'s **${kW.weaponName}** sticks to targets, so ${L.name}'s **${tool(kL, "mobility")}** doesn't shake it off.`);
  if (has(kW, "mobility") && !has(kL, "cc") && (L.role === "support" || kL.weapon.long))
    add(`${W.name} can reach ${L.name} with **${tool(kW, "mobility")}**, and ${L.name} has no stun, sleep or knockback to stop it.`);
  if (has(kW, "barrier") && (kL.weapon.long || kL.weapon.projectile) && !kL.weapon.beam)
    add(`**${tool(kW, "barrier")}** soaks up ${L.name}'s **${kL.weaponName}** while ${W.name}'s team moves in.`);
  if (kW.weapon.short && !has(kL, "mobility") && !kL.weapon.short)
    add(`${L.name} has no quick escape, so ${W.name}'s close-range **${kW.weaponName}** gets full value once they're in range.`);
  if (kW.weapon.long && kL.weapon.short && !has(kL, "mobility"))
    add(`${W.name}'s **${kW.weaponName}** out-ranges ${L.name}, who has to walk into it to fight back.`);
  if (has(kW, "stealth") && !has(kL, "cc") && L.role !== "tank")
    add(`${W.name} can sneak up with **${tool(kW, "stealth")}** and start the fight on their own terms.`);
  if (L.role === "tank" && W.role !== "tank" && (has(kW, "antiheal") || kW.weapon.beam || kW.weapon.long))
    add(`${L.name} is a big target, and ${W.name}'s ${has(kW, "antiheal") ? `**${tool(kW, "antiheal")}**` : `**${kW.weaponName}**`} punishes that.`);
  return out;
}

/**
 * Head-to-head for hero a vs hero b. rating > 0 means a wins (same sign as engine.matchup(a, b).rating).
 * Returns { winner, loser, even, why: [winner's edges], fightBack: [loser's edges], styleWhy }.
 */
export function headToHead(a, b, ka, kb, rating, styleWhy) {
  const even = Math.abs(rating) < 1;
  const [W, L, kW, kL] = rating >= 0 ? [a, b, ka, kb] : [b, a, kb, ka];
  return { winner: W, loser: L, even, rating, why: edges(W, L, kW, kL).slice(0, 3), fightBack: edges(L, W, kL, kW).slice(0, 2), styleWhy: styleWhy || "" };
}

// ---------- how to play: job by sub-role, and play style detail ----------
export const SUBROLE_JOB = {
  initiator: ["You start fights: pick a target in the backline and jump on it with your team right behind you.", "Use your mobility to go in and to get out. A dive tank who can't escape just feeds.", "Call your dive so your damage heroes and supports follow on the same target."],
  stalwart: ["You hold the line: stand in front, block damage for your team, and win the fight over the objective.", "Walk forward together with your team, never alone. Take space a few steps at a time.", "Save your defensive tools for the big enemy damage, not the chip damage."],
  bruiser: ["You brawl: get in close, deal heavy damage, and make the enemy team deal with you.", "Use cover and your survival tools to stay alive in the middle of the fight.", "Push in when your team can follow, and back off to heal between fights."],
  flanker: ["You go around: come at the enemy from the side or behind and take out squishy targets.", "Go for supports first. A dead support usually wins the fight for your team.", "Time your flank with your team's attack so the enemy has to look two ways."],
  sharpshooter: ["You land precise shots from range, often picks that start the fight 5v4.", "Find a safe angle with cover and a way out, and move after a couple of shots.", "Look for heads and low-health targets. One good pick is worth more than lots of chip damage."],
  specialist: ["You create pressure in one special way: an area to deny, a choke to hold, or a lot of damage to spread.", "Play your strength: set up where your tools work best, like chokes, corners, or the point.", "Let your tank make space first, then use your kit to punish enemies who walk in."],
  recon: ["You find and expose targets: scout the enemy, pick off anyone out of position, and give your team the info.", "Stay mobile and avoid even fights. Take the fights you choose.", "Tell your team when the enemy is split or a key hero is out of position."],
  tactician: ["You change fights with utility: your big tools can swing a teamfight, not just your healing.", "Hold your key cooldowns for the enemy's biggest threat or their ultimate.", "Heal from a safe angle and add damage or utility when your team is healthy."],
  survivor: ["You keep yourself alive while helping the team: your mobility or self-sustain lets you play bolder spots.", "Stay close enough to heal, but use your escape tools the moment you get jumped.", "Pressure enemies when your team is healthy. A support who adds damage helps win fights."],
  medic: ["You are the main healing: keep your tank and whoever is taking damage alive.", "Stand behind your team where you can see them, and keep cover between you and the enemy.", "Watch for divers. Call for help and move toward your team when someone jumps you."],
};
export const ROLE_JOB_FALLBACK = {
  tank: SUBROLE_JOB.stalwart, damage: SUBROLE_JOB.specialist, support: SUBROLE_JOB.medic,
};
export const STYLE_DETAIL = {
  poke: { label: "Poke", line: "fights from range and chips the enemy before they can engage",
    tips: ["Take high ground and off-angles with cover nearby.", "Deal damage before the fight starts, then keep your distance.", "Avoid getting dragged into close fights. Back off when divers come."] },
  rush: { label: "Rush (brawl)", line: "walks in with the team and wins close fights",
    tips: ["Stay grouped and move in together behind your tank.", "Fight up close around corners and the objective.", "Commit at the same time as your team, then pull back together."] },
  dive: { label: "Dive", line: "jumps onto isolated targets with the team",
    tips: ["Wait for your team's dive, then hit the same target.", "Pick enemies who are alone or far from their team.", "Get out between dives to heal and reset your cooldowns."] },
};
export function styleProfile(h) {
  if (!h?.style) return null;
  const sorted = Object.entries(h.style).sort((x, y) => y[1] - x[1]);
  const [main, second] = sorted;
  return { main: main[0], second: second && second[1] >= 70 ? second[0] : null, values: h.style };
}

// ---------- how to play a hero on a specific map ----------
const MODE_STYLE = {
  Control: { poke: "Control points are small, so poke from just outside the point and punish anyone who stands on it.", rush: "Brawl on the point itself. Control rewards walking in together and winning the close fight.", dive: "Dive enemies as they walk onto the point, and clean up anyone who falls behind." },
  Escort: { poke: "Hold long sightlines ahead of the payload and chip the enemy before they reach the choke.", rush: "Push through chokes as a group, right behind the payload.", dive: "Jump the backline that sets up behind the choke, so your team can walk through." },
  Hybrid: { poke: "On Point A, hold the long angles. On the payload part, play like Escort and cover the chokes.", rush: "Brawl on Point A, then stick to the payload through the streets.", dive: "Dive the defenders' backline on Point A, then pick off anyone who rotates late on the payload." },
  Push: { poke: "Push streets are long, so take the side buildings and poke from them while the robot moves.", rush: "Walk with the robot and win the fight around it, then push forward fast.", dive: "Flank through the side routes and dive anyone guarding the robot alone." },
  Flashpoint: { poke: "Points are far apart, so set up early on the next point and poke the team that arrives.", rush: "Rotate as a group and fight on the point together. Fast rotations win Flashpoint.", dive: "Your mobility is great here: get to the next point first and pick off stragglers." },
};
const MODE_ROLE = {
  Control: { tank: "Stand on the point as much as you safely can. Time on the point wins the round.", damage: "Pressure the enemy healers from the side of the point.", support: "Keep your tank alive on the point, and stay behind cover just off it." },
  Escort: { tank: "Lead your team through the choke on attack, or hold the choke on defense.", damage: "Take an angle that covers the choke and the payload.", support: "Stay near the payload so you can heal whoever is pushing it." },
  Hybrid: { tank: "Take space toward Point A, then keep the payload moving.", damage: "Kill the first enemy who steps out on Point A to start the fight 5v4.", support: "Heal from behind the first choke on Point A, and follow the payload after." },
  Push: { tank: "Walk the robot forward and keep the street clear in front of it.", damage: "Use the side buildings to get angles on enemies near the robot.", support: "Stay close to your team on the long street; it's easy to get cut off." },
  Flashpoint: { tank: "Arrive with your team and take space on the new point.", damage: "Catch enemies who rotate alone between points.", support: "Rotate with your team, never alone. Being late to a point is how supports die." },
};
export function mapTips(h, m, kit, stat, points) {
  const tips = [];
  const prof = styleProfile(h);
  if (stat) tips.push(stat);
  if (prof && MODE_STYLE[m.mode]) tips.push(`**${STYLE_DETAIL[prof.main].label} on ${m.mode}:** ${MODE_STYLE[m.mode][prof.main]}`);
  if (MODE_ROLE[m.mode]?.[h.role]) tips.push(`**As a ${h.role === "damage" ? "damage hero" : h.role}:** ${MODE_ROLE[m.mode][h.role]}`);
  if (kit?.known) {
    if (has(kit, "flight") && ["Escort", "Hybrid", "Control"].includes(m.mode)) tips.push(`**Use the height:** ${tool(kit, "flight")} lets you fight from above the chokes and the point, where few heroes can look.`);
    else if (has(kit, "mobility") && ["Push", "Flashpoint"].includes(m.mode)) tips.push(`**Rotate fast:** use ${tool(kit, "mobility")} to get between points and side routes before the enemy does.`);
    else if (has(kit, "mobility") && ["Escort", "Hybrid"].includes(m.mode)) tips.push(`**Get around the choke:** use ${tool(kit, "mobility")} to take a side route on ${m.name} instead of walking into the choke.`);
    else if (has(kit, "mobility") && m.mode === "Control") tips.push(`**Contest late:** ${tool(kit, "mobility")} lets you touch the point at the last second to stop a capture.`);
    if (has(kit, "heal") && h.role === "support" && ["Push", "Flashpoint"].includes(m.mode)) tips.push(`**Long distances:** heal on the move with ${tool(kit, "heal")} so no one arrives at the fight half-dead.`);
    if (has(kit, "antiheal") && m.mode === "Control") tips.push(`**Win the brawl:** save ${tool(kit, "antiheal")} for when the enemy stacks on the point together.`);
    if (has(kit, "barrier") && ["Escort", "Hybrid", "Push"].includes(m.mode)) tips.push(`**Break the choke:** ${tool(kit, "barrier")} lets your team walk through the chokes on ${m.name}.`);
    if (has(kit, "cc") && m.mode === "Control") tips.push(`**Clear the point:** ${tool(kit, "cc")} can knock, stop or catch enemies trying to touch the point.`);
    if (kit.weapon.long && ["Escort", "Hybrid"].includes(m.mode)) tips.push(`**Long sightlines:** ${m.name} has long routes toward the payload, a good fit for ${kit.weaponName}.`);
  }
  if (points?.length) tips.push(`**The points:** ${points.join(", ")}. Each round is on a different one, so learn the cover on each.`);
  return tips;
}
