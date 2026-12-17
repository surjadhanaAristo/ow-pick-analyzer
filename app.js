import { createEngine } from "./engine.js";

// Set to false to replace Blizzard portraits with role-colored initial badges (for publishing).
const USE_PORTRAITS = true;

const ROLE_SLOTS = ["tank", "damage", "damage", "support", "support"];
const ROLE_LABEL = { tank: "Tank", damage: "Damage", support: "Support" };
const SIDED = new Set(["Escort", "Hybrid"]);
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) e.append(k);
  return e;
};
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("owpa." + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("owpa." + k, JSON.stringify(v)); } catch {} },
};

const data = await (await fetch("data/ow-data.json")).json();
const E = createEngine(data);
const heroes = data.heroes;
const byRole = (role) => heroes.filter((h) => h.role === role).sort((a, b) => a.name.localeCompare(b.name));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => arr.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

function portrait(id) {
  const h = E.hero[id];
  if (!h) return el("div", { className: "portrait" });
  const initials = h.name.replace(/[^A-Za-z ]/g, "").split(" ").map((w) => w[0]).join("").slice(0, 2);
  const badge = () => el("div", { className: "portrait", style: `background:${h.color}`, textContent: initials, title: h.name });
  if (!USE_PORTRAITS) return badge();
  // Falls back to a badge if the image can't load (e.g. blocked by the host).
  const img = el("img", { className: "portrait", src: h.portrait, alt: h.name, loading: "lazy" });
  img.onerror = () => img.replaceWith(badge());
  return img;
}

// ---------- tabs, rank, footer ----------
document.querySelectorAll("nav button").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll("nav button, .tab").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    $("tab-" + b.dataset.tab).classList.add("active");
  })
);
for (const t of data.tiers) $("rank").append(el("option", { value: t, textContent: t === "All" ? "All ranks" : t === "Grandmaster" ? "Grandmaster+" : t }));
$("rank").value = store.get("rank", "All");
$("rank").addEventListener("change", () => { store.set("rank", $("rank").value); renderCustom(); });
$("footer").innerHTML = `Data snapshot ${data.meta.builtAt}. Win, pick and ban rates: <a href="${data.meta.sources[0]}" target="_blank">Blizzard hero stats</a> (Competitive, PC, Americas).
  Counters, duos and play style: <a href="${data.meta.sources[1]}" target="_blank">Counterwatch</a>.<br>Attack/defense advice is a rule of thumb, not stats. Not affiliated with Blizzard.`;

// ---------- pools ----------
let pools = store.get("pools", null) || { "My pool": heroes.map((h) => h.id) };
let activePool = store.get("activePool", Object.keys(pools)[0]);
const savePools = () => { store.set("pools", pools); store.set("activePool", activePool); };
function refreshPoolSelects() {
  for (const sel of [$("p-select"), $("c-pool")]) {
    sel.innerHTML = "";
    if (sel.id === "c-pool") sel.append(el("option", { value: "", textContent: "All heroes" }));
    for (const n of Object.keys(pools)) sel.append(el("option", { value: n, textContent: n }));
  }
  $("p-select").value = activePool;
  $("c-pool").value = store.get("customPool", activePool) in pools ? store.get("customPool", activePool) : "";
}
function renderPoolGrid() {
  const grid = $("p-grid");
  grid.innerHTML = "";
  const pool = new Set(pools[activePool] || []);
  for (const role of ["tank", "damage", "support"]) {
    const count = byRole(role).filter((h) => pool.has(h.id)).length;
    grid.append(el("div", { className: "pool-role", textContent: `${ROLE_LABEL[role]} (${count})` }));
    for (const h of byRole(role)) {
      const b = el("button", { className: "pool-hero" + (pool.has(h.id) ? " on" : "") }, portrait(h.id), h.name);
      b.onclick = () => {
        pool.has(h.id) ? pool.delete(h.id) : pool.add(h.id);
        pools[activePool] = [...pool];
        savePools(); renderPoolGrid(); renderCustom();
      };
      grid.append(b);
    }
  }
}
$("p-select").onchange = () => { activePool = $("p-select").value; savePools(); renderPoolGrid(); };
$("p-new").onclick = () => {
  const n = $("p-name").value.trim();
  if (!n || pools[n]) return ($("p-msg").textContent = n ? "A pool with that name already exists." : "Type a name first.");
  pools[n] = []; activePool = n; $("p-name").value = ""; $("p-msg").textContent = `Created "${n}".`;
  savePools(); refreshPoolSelects(); renderPoolGrid();
};
$("p-rename").onclick = () => {
  const n = $("p-name").value.trim();
  if (!n || pools[n]) return ($("p-msg").textContent = n ? "A pool with that name already exists." : "Type the new name first.");
  pools[n] = pools[activePool]; delete pools[activePool]; activePool = n; $("p-name").value = ""; $("p-msg").textContent = `Renamed to "${n}".`;
  savePools(); refreshPoolSelects(); renderPoolGrid();
};
$("p-all").onclick = () => { pools[activePool] = heroes.map((h) => h.id); $("p-msg").textContent = `Selected every hero in "${activePool}".`; savePools(); renderPoolGrid(); renderCustom(); };
$("p-clear").onclick = () => { pools[activePool] = []; $("p-msg").textContent = `Cleared "${activePool}". Click heroes to add them.`; savePools(); renderPoolGrid(); renderCustom(); };
let armedDelete = false;
$("p-delete").onclick = () => {
  if (Object.keys(pools).length < 2) return ($("p-msg").textContent = "You need at least one pool.");
  if (!armedDelete) { armedDelete = true; $("p-delete").textContent = "Click again to delete"; setTimeout(() => { armedDelete = false; $("p-delete").textContent = "Delete"; }, 3000); return; }
  armedDelete = false; $("p-delete").textContent = "Delete";
  delete pools[activePool]; activePool = Object.keys(pools)[0];
  savePools(); refreshPoolSelects(); renderPoolGrid(); renderCustom();
};

// ---------- shared rendering ----------
function factorList(r) {
  return el("ul", { className: "factors" }, r.factors.map((f) =>
    el("li", { className: f.tone },
      el("span", { className: "pts", textContent: (f.points > 0 ? "+" : "") + f.points }),
      el("span", { className: "key", textContent: { rank: "Rank", map: "Map", counters: "Matchups", synergy: "Duos", style: "Comp", side: "Side" }[f.key] }),
      el("span", { textContent: f.text }))));
}
function resultCard(r, { open = false, grade = null } = {}) {
  const h = E.hero[r.heroId];
  const head = el("div", { className: "card-head" },
    grade ? el("div", { className: "grade " + grade, textContent: grade }) : null,
    portrait(r.heroId),
    el("div", { className: "name", textContent: h.name }),
    el("div", { className: "score " + (r.score >= 0 ? "pos" : "neg"), textContent: (r.score > 0 ? "+" : "") + r.score }));
  const card = el("div", { className: "card" + (open ? " open" : "") }, head, factorList(r));
  head.onclick = () => card.classList.toggle("open");
  return card;
}

// ---------- custom mode ----------
const mapSelect = $("c-map");
for (const mode of data.modes) {
  const g = el("optgroup", { label: mode });
  for (const m of data.maps.filter((m) => m.mode === mode)) g.append(el("option", { value: m.id, textContent: m.name }));
  mapSelect.append(g);
}
const custom = store.get("custom", { map: "kings-row", side: "attack", role: "damage", allies: {}, enemies: {} });
mapSelect.value = custom.map; $("c-side").value = custom.side; $("c-role").value = custom.role;

function slotSelect(role, value, onChange) {
  const s = el("select", {}, el("option", { value: "", textContent: "— empty —" }), byRole(role).map((h) => el("option", { value: h.id, textContent: h.name })));
  s.value = value || "";
  s.onchange = () => onChange(s.value);
  return s;
}
function renderSlots() {
  const myRole = $("c-role").value;
  const youIndex = ROLE_SLOTS.indexOf(myRole);
  const allies = $("c-allies"), enemies = $("c-enemies");
  allies.innerHTML = enemies.innerHTML = "";
  ROLE_SLOTS.forEach((role, i) => {
    if (i === youIndex) {
      allies.append(el("div", { className: "slot" }, el("span", { className: "role-tag", textContent: ROLE_LABEL[role] }), el("div", { className: "portrait", textContent: "?" }), el("div", { className: "you", textContent: "You" })));
    } else {
      const v = custom.allies[i];
      allies.append(el("div", { className: "slot" }, el("span", { className: "role-tag", textContent: ROLE_LABEL[role] }), portrait(v), slotSelect(role, v, (x) => { custom.allies[i] = x; saveCustom(); renderSlots(); renderCustom(); })));
    }
    const v = custom.enemies[i];
    enemies.append(el("div", { className: "slot" }, el("span", { className: "role-tag", textContent: ROLE_LABEL[role] }), portrait(v), slotSelect(role, v, (x) => { custom.enemies[i] = x; saveCustom(); renderSlots(); renderCustom(); })));
  });
}
function saveCustom() { store.set("custom", custom); }
function customCtx() {
  const youIndex = ROLE_SLOTS.indexOf($("c-role").value);
  return {
    rank: $("rank").value, mapId: mapSelect.value,
    side: SIDED.has(E.map[mapSelect.value].mode) ? $("c-side").value : null,
    allies: ROLE_SLOTS.map((_, i) => (i === youIndex ? null : custom.allies[i])).filter(Boolean),
    enemies: Object.values(custom.enemies).filter(Boolean),
  };
}
function renderCustom() {
  const mode = E.map[mapSelect.value].mode;
  $("c-side").disabled = !SIDED.has(mode);
  const ctx = customCtx();
  const role = $("c-role").value;
  const poolName = $("c-pool").value;
  const pool = poolName ? pools[poolName] : null;
  const ranked = E.rankHeroes(ctx, { role });
  const mine = pool ? ranked.filter((r) => pool.includes(r.heroId)) : ranked;
  const grades = Object.fromEntries(mine.map((r) => [r.heroId, E.gradePick(r.heroId, ctx, role).grade]));
  $("c-hint").textContent = `${E.map[ctx.mapId].name} (${mode}${ctx.side ? ", " + ctx.side : ""}) · ${ctx.enemies.length}/5 enemies set · Click a hero to see why.`;
  $("c-results").innerHTML = "";
  if (!mine.length) $("c-results").append(el("p", { className: "hint", textContent: "No heroes of this role in the selected pool." }));
  mine.forEach((r, i) => $("c-results").append(resultCard(r, { open: i === 0, grade: grades[r.heroId] })));
  $("c-best").innerHTML = "";
  ranked.slice(0, 3).forEach((r) => $("c-best").append(resultCard(r)));
}
for (const [id, key] of [["c-map", "map"], ["c-side", "side"], ["c-role", "role"]])
  $(id).addEventListener("change", () => { custom[key] = $(id).value; saveCustom(); renderSlots(); renderCustom(); });
$("c-pool").addEventListener("change", () => { store.set("customPool", $("c-pool").value); renderCustom(); });

// ---------- challenge mode ----------
const DIFF = { easy: { choices: 4, mult: 1 }, normal: { choices: 8, mult: 1.5 }, hard: { choices: 99, mult: 2 } };
const POINTS = { A: 100, B: 70, C: 40, D: 15, F: 0 };
const game = store.get("game", { score: 0, streak: 0, best: 0, rounds: 0 });
$("g-role").value = store.get("gRole", "damage"); $("g-diff").value = store.get("gDiff", "normal");
function renderBoard() { for (const k of ["score", "streak", "best", "rounds"]) $("g-" + k).textContent = game[k]; store.set("game", game); }

function newRound() {
  store.set("gRole", $("g-role").value); store.set("gDiff", $("g-diff").value);
  const role = $("g-role").value;
  const diff = DIFF[$("g-diff").value];
  const m = pick(data.maps);
  const side = SIDED.has(m.mode) ? pick(["attack", "defense"]) : null;
  const used = new Set();
  const draw = (r) => { const h = pick(byRole(r).filter((x) => !used.has(x.id))); used.add(h.id); return h.id; };
  const youIndex = ROLE_SLOTS.indexOf(role);
  const allyRoles = ROLE_SLOTS.map((r, i) => (i === youIndex ? null : r));
  const allies = allyRoles.map((r) => (r ? draw(r) : null));
  const enemies = ROLE_SLOTS.map((r) => draw(r));
  const ctx = { rank: $("rank").value, mapId: m.id, side, allies: allies.filter(Boolean), enemies };
  const usePool = $("g-pool").checked;
  let options = byRole(role).filter((h) => !used.has(h.id) && (!usePool || (pools[activePool] || []).includes(h.id))).map((h) => h.id);
  if (options.length < 2) options = byRole(role).filter((h) => !used.has(h.id)).map((h) => h.id);
  // Always include the true best pick among the choices.
  const ranked = E.rankHeroes(ctx, { role }).filter((r) => options.includes(r.heroId));
  let choices = shuffle(options).slice(0, diff.choices);
  if (!choices.includes(ranked[0].heroId)) choices[0] = ranked[0].heroId;
  choices = shuffle(choices);

  const root = $("g-round");
  root.innerHTML = "";
  const lineup = (label, ids) => el("div", { className: "lineup" }, el("span", { className: "lbl", textContent: label }),
    ids.map((id) => id ? el("div", { className: "mini" }, portrait(id), E.hero[id].name) : el("div", { className: "mini you" }, el("div", { className: "portrait", textContent: "?" }), "You")));
  root.append(el("div", { className: "scenario" },
    el("div", { className: "map" }, m.name + " ", el("small", { textContent: `${m.mode}${side ? " · " + side : ""} · ${ctx.rank === "All" ? "All ranks" : ctx.rank}` })),
    lineup("Your team", allies), lineup("Enemy team", enemies)));
  root.append(el("h2", { textContent: `Pick your ${ROLE_LABEL[role]}`, style: "font-size:16px;text-transform:uppercase;color:var(--accent)" }));
  const grid = el("div", { className: "choices" }, choices.map((id) => {
    const b = el("button", { className: "choice" }, portrait(id), E.hero[id].name);
    b.onclick = () => reveal(id, ctx, role, choices, diff);
    return b;
  }));
  root.append(grid);
}

function reveal(id, ctx, role, choices, diff) {
  const ranked = E.rankHeroes(ctx, { role }).filter((r) => choices.includes(r.heroId));
  const best = ranked[0], worst = ranked[ranked.length - 1];
  const mine = ranked.find((r) => r.heroId === id);
  const gap = best.score - mine.score, spread = Math.max(1, best.score - worst.score);
  const ratio = gap / spread;
  const grade = ratio <= 0.1 ? "A" : ratio <= 0.25 ? "B" : ratio <= 0.45 ? "C" : ratio <= 0.65 ? "D" : "F";
  const pts = Math.round(POINTS[grade] * diff.mult);
  game.rounds++; game.score += pts;
  game.streak = grade === "A" || grade === "B" ? game.streak + 1 : 0;
  game.best = Math.max(game.best, game.streak);
  renderBoard();

  const root = $("g-round");
  root.querySelector(".choices").remove();
  const pos = ranked.findIndex((r) => r.heroId === id) + 1;
  root.append(el("div", { className: "verdict" }, el("div", { className: "grade " + grade, textContent: grade }),
    el("div", {}, el("b", { textContent: `${E.hero[id].name}: #${pos} of ${ranked.length} choices · +${pts} points` }), el("br"),
      el("span", { className: "hint", textContent: id === best.heroId ? "That's the best pick here." : `Best pick was ${E.hero[best.heroId].name} (${best.score > 0 ? "+" : ""}${best.score} vs your ${mine.score > 0 ? "+" : ""}${mine.score}).` }))));
  root.append(el("h2", { className: "hint", textContent: "Your pick" }), resultCard(mine, { open: true, grade }));
  if (id !== best.heroId) root.append(el("h2", { className: "hint", textContent: "Best pick" }), resultCard(best, { open: true, grade: "A" }));
  root.append(el("h2", { className: "hint", textContent: "All choices ranked" }), ...ranked.map((r) => resultCard(r)));
  const next = el("button", { className: "primary", textContent: "Next round", style: "margin-top:12px" });
  next.onclick = newRound;
  root.append(next);
  next.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
$("g-new").onclick = newRound;

// ---------- init ----------
refreshPoolSelects();
renderPoolGrid();
renderSlots();
renderCustom();
renderBoard();
newRound();
