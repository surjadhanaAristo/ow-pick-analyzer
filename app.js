import { createEngine } from "./engine.js?v=5";
import { setBackdrop, countUp, confetti, floatText, sfx, isMuted, setMuted } from "./fx.js?v=5";

// Set to false to replace Blizzard portraits with role-colored initial badges (for publishing).
const USE_PORTRAITS = true;

const ROLE_SLOTS = ["tank", "damage", "damage", "support", "support"];
const ROLE_LABEL = { tank: "Tank", damage: "Damage", support: "Support" };
const SIDED = new Set(["Escort", "Hybrid"]);
const FACTOR_LABEL = { rank: "Rank", map: "Map", counters: "Matchups", synergy: "Duos", style: "Comp", side: "Side" };
const ICON = {
  on: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>',
  off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>',
};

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
const mapImages = await fetch("data/map-images.json").then((r) => r.json()).catch(() => ({}));
const E = createEngine(data);
const heroes = data.heroes;
const byRole = (role) => heroes.filter((h) => h.role === role).sort((a, b) => a.name.localeCompare(b.name));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => arr.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

function portrait(id) {
  const h = E.hero[id];
  if (!h) return el("div", { className: "portrait", textContent: "+" });
  const initials = h.name.replace(/[^A-Za-z ]/g, "").split(" ").map((w) => w[0]).join("").slice(0, 2);
  const badge = () => el("div", { className: "portrait", style: `background:${h.color}`, textContent: initials, title: h.name });
  if (!USE_PORTRAITS) return badge();
  const img = el("img", { className: "portrait", src: h.portrait, alt: h.name, loading: "lazy" });
  img.onerror = () => img.replaceWith(badge()); // falls back if the image is blocked
  return img;
}

// ---------- map pictures (crossfading slideshow inside a banner) ----------
const sized = (u) => u + "/revision/latest/scale-to-width-down/1280";
let slideTimers = new Map();
function mountMapArt(banner, mapId) {
  banner.querySelector(".map-art")?.remove();
  banner.querySelector(".thumbs")?.remove();
  clearInterval(slideTimers.get(banner));
  const urls = mapImages[mapId] || [];
  if (!urls.length) return;
  const art = el("div", { className: "map-art" });
  const imgs = urls.map((u, i) => {
    const img = el("img", { src: sized(u), alt: "", referrerPolicy: "no-referrer", className: i === 0 ? "on" : "" });
    img.onerror = () => img.remove();
    return img;
  });
  art.append(...imgs);
  banner.prepend(art);
  let cur = 0;
  const show = (i) => {
    cur = i;
    imgs.forEach((im, k) => im.classList.toggle("on", k === i));
    thumbs.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
  };
  const thumbs = el("div", { className: "thumbs" }, urls.map((u, i) => {
    const b = el("button", { className: i === 0 ? "on" : "", ariaLabel: `Map picture ${i + 1}` },
      el("img", { src: sized(u), alt: "", referrerPolicy: "no-referrer", loading: "lazy" }));
    b.onclick = () => { sfx.click(); show(i); clearInterval(slideTimers.get(banner)); };
    return b;
  }));
  if (urls.length > 1) {
    banner.append(thumbs);
    slideTimers.set(banner, setInterval(() => show((cur + 1) % urls.length), 6000));
  }
}

// ---------- header: tabs, rank, sound, footer ----------
const pill = document.querySelector("nav .pill");
function movePill() {
  const b = document.querySelector("nav button.active");
  pill.style.left = b.offsetLeft + "px";
  pill.style.width = b.offsetWidth + "px";
}
document.querySelectorAll("nav button").forEach((b) =>
  b.addEventListener("click", () => {
    if (b.classList.contains("active")) return;
    sfx.tab();
    document.querySelectorAll("nav button, .tab").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    $("tab-" + b.dataset.tab).classList.add("active");
    movePill();
  })
);
addEventListener("resize", movePill);
document.fonts?.ready.then(movePill);

for (const t of data.tiers) $("rank").append(el("option", { value: t, textContent: t === "All" ? "All ranks" : t === "Grandmaster" ? "Grandmaster+" : t }));
$("rank").value = store.get("rank", "All");
$("rank").addEventListener("change", () => { sfx.click(); store.set("rank", $("rank").value); renderCustom(); });

const soundBtn = $("sound");
const paintSound = () => { soundBtn.innerHTML = isMuted() ? ICON.off : ICON.on; soundBtn.title = isMuted() ? "Sound off" : "Sound on"; };
soundBtn.onclick = () => { setMuted(!isMuted()); paintSound(); sfx.select(); };
paintSound();

$("footer").innerHTML = `Data snapshot ${data.meta.builtAt}. Win, pick and ban rates: <a href="${data.meta.sources[0]}" target="_blank" rel="noopener">Blizzard hero stats</a> (Competitive, PC, Americas).
  Counters, duos and play style: <a href="${data.meta.sources[1]}" target="_blank" rel="noopener">Counterwatch</a>.<br>Attack/defense advice is a rule of thumb, not stats. Map pictures from the <a href="https://overwatch.fandom.com/" target="_blank" rel="noopener">Overwatch Wiki</a>. Not affiliated with Blizzard.`;

// Soft click on every button and select.
document.addEventListener("pointerdown", (e) => { if (e.target.closest("select")) sfx.click(); });

// ---------- pools ----------
let pools = store.get("pools", null) || { "My pool": heroes.map((h) => h.id) };
let activePool = store.get("activePool", Object.keys(pools)[0]);
if (!pools[activePool]) activePool = Object.keys(pools)[0];
const savePools = () => { store.set("pools", pools); store.set("activePool", activePool); };
function refreshPoolSelects() {
  for (const sel of [$("p-select"), $("c-pool")]) {
    sel.innerHTML = "";
    if (sel.id === "c-pool") sel.append(el("option", { value: "", textContent: "All heroes" }));
    for (const n of Object.keys(pools)) sel.append(el("option", { value: n, textContent: n }));
  }
  $("p-select").value = activePool;
  const cp = store.get("customPool", activePool);
  $("c-pool").value = cp in pools ? cp : "";
}
function renderPoolGrid(flipId = null) {
  const grid = $("p-grid");
  grid.innerHTML = "";
  const pool = new Set(pools[activePool] || []);
  for (const role of ["tank", "damage", "support"]) {
    const list = byRole(role);
    const count = list.filter((h) => pool.has(h.id)).length;
    grid.append(el("div", { className: "pool-role" }, ROLE_LABEL[role], el("small", { textContent: `${count} of ${list.length}` })));
    for (const h of list) {
      const b = el("button", { className: "pool-hero" + (pool.has(h.id) ? " on" : "") + (h.id === flipId ? " flip" : "") }, portrait(h.id), h.name);
      b.onclick = () => {
        pool.has(h.id) ? (pool.delete(h.id), sfx.click()) : (pool.add(h.id), sfx.select());
        pools[activePool] = [...pool];
        savePools(); renderPoolGrid(h.id); renderCustom(false);
      };
      grid.append(b);
    }
  }
}
const poolMsg = (t) => ($("p-msg").textContent = t);
$("p-select").onchange = () => { activePool = $("p-select").value; savePools(); renderPoolGrid(); };
$("p-new").onclick = () => {
  const n = $("p-name").value.trim();
  if (!n || pools[n]) return poolMsg(n ? "A pool with that name already exists." : "Type a name first.");
  pools[n] = []; activePool = n; $("p-name").value = ""; poolMsg(`Created "${n}". Click heroes to add them.`);
  sfx.select(); savePools(); refreshPoolSelects(); renderPoolGrid();
};
$("p-rename").onclick = () => {
  const n = $("p-name").value.trim();
  if (!n || pools[n]) return poolMsg(n ? "A pool with that name already exists." : "Type the new name first.");
  pools[n] = pools[activePool]; delete pools[activePool]; activePool = n; $("p-name").value = ""; poolMsg(`Renamed to "${n}".`);
  sfx.select(); savePools(); refreshPoolSelects(); renderPoolGrid();
};
$("p-all").onclick = () => { pools[activePool] = heroes.map((h) => h.id); poolMsg(`Selected every hero in "${activePool}".`); sfx.select(); savePools(); renderPoolGrid(); renderCustom(false); };
$("p-clear").onclick = () => { pools[activePool] = []; poolMsg(`Cleared "${activePool}". Click heroes to add them.`); sfx.click(); savePools(); renderPoolGrid(); renderCustom(false); };
let armedDelete = false;
$("p-delete").onclick = () => {
  if (Object.keys(pools).length < 2) return poolMsg("You need at least one pool.");
  if (!armedDelete) { armedDelete = true; $("p-delete").textContent = "Click again to delete"; setTimeout(() => { armedDelete = false; $("p-delete").textContent = "Delete"; }, 3000); return; }
  armedDelete = false; $("p-delete").textContent = "Delete";
  delete pools[activePool]; activePool = Object.keys(pools)[0];
  sfx.click(); savePools(); refreshPoolSelects(); renderPoolGrid(); renderCustom(false);
};

// ---------- shared rendering ----------
function factorList(r) {
  return el("div", { className: "factors-wrap" }, el("ul", { className: "factors" }, r.factors.map((f, j) =>
    el("li", { className: f.tone, style: `--j:${j}` },
      el("span", { className: "pts", textContent: (f.points > 0 ? "+" : "") + f.points }),
      el("span", { className: "key", textContent: FACTOR_LABEL[f.key] }),
      el("span", { textContent: f.text })))));
}
function resultCard(r, { open = false, grade = null, i = 0, max = null } = {}) {
  const h = E.hero[r.heroId];
  const score = el("div", { className: "score " + (r.score >= 0 ? "pos" : "neg"), textContent: "0" });
  const chev = el("span"); chev.innerHTML = ICON.chev;
  const meter = max ? el("div", { className: "meter" }, el("i", { style: `width:${Math.max(4, Math.min(100, ((r.score + max) / (2 * max)) * 100))}%` })) : null;
  const head = el("div", { className: "card-head" },
    grade ? el("div", { className: "grade " + grade, textContent: grade }) : null,
    portrait(r.heroId), el("div", { className: "name", textContent: h.name }), meter, score, chev.firstChild);
  const card = el("div", { className: "panel card" + (open ? " open" : ""), style: `--i:${i}` }, head, factorList(r));
  head.onclick = () => { card.classList.toggle("open"); sfx.click(); };
  setTimeout(() => countUp(score, r.score), i * 55 + 100);
  return card;
}

// ---------- hero picker modal ----------
function openPicker(role, current, taken, onPick) {
  sfx.open();
  const close = () => { modal.classList.add("closing"); setTimeout(() => modal.remove(), 180); removeEventListener("keydown", onKey); };
  const onKey = (e) => e.key === "Escape" && close();
  addEventListener("keydown", onKey);
  const search = el("input", { placeholder: "Search heroes", type: "search" });
  const grid = el("div", { className: "picker-grid" });
  const draw = () => {
    grid.innerHTML = "";
    const q = search.value.trim().toLowerCase();
    byRole(role).filter((h) => !q || h.name.toLowerCase().includes(q)).forEach((h, i) => {
      const b = el("button", { className: (taken.has(h.id) ? "taken" : "") + (h.id === current ? " current" : ""), style: `--i:${i}`, title: taken.has(h.id) ? "Already on this team" : "" }, portrait(h.id), h.name);
      b.onclick = () => { sfx.select(); onPick(h.id); close(); };
      grid.append(b);
    });
  };
  search.oninput = draw;
  const clear = el("button", { textContent: "Clear slot" });
  clear.onclick = () => { sfx.click(); onPick(""); close(); };
  const x = el("button", { textContent: "Close" });
  x.onclick = close;
  const modal = el("div", { className: "modal" }, el("div", { className: "panel sheet" },
    el("div", { className: "sheet-head" }, el("h3", { textContent: `Choose a ${ROLE_LABEL[role].toLowerCase()} hero` }), search, clear, x), grid));
  modal.onclick = (e) => e.target === modal && close();
  document.body.append(modal);
  draw();
  search.focus({ preventScroll: true });
}

// ---------- custom mode ----------
const mapSelect = $("c-map");
for (const mode of data.modes) {
  const g = el("optgroup", { label: mode });
  for (const m of data.maps.filter((m) => m.mode === mode)) g.append(el("option", { value: m.id, textContent: m.name }));
  mapSelect.append(g);
}
const custom = store.get("custom", { map: "kings-row", side: "attack", role: "damage", allies: {}, enemies: {} });
if (!E.map[custom.map]) custom.map = "kings-row";
mapSelect.value = custom.map; $("c-side").value = custom.side; $("c-role").value = custom.role;
const saveCustom = () => store.set("custom", custom);

function slotButton(role, value, taken, onPick, popped) {
  const b = el("button", { className: "slot" + (popped ? " pop" : "") },
    portrait(value), el("span", { className: "slot-name" + (value ? "" : " empty"), textContent: value ? E.hero[value].name : `Pick a ${ROLE_LABEL[role].toLowerCase()}` }),
    el("span", { className: "role-tag", textContent: ROLE_LABEL[role] }));
  b.onclick = () => openPicker(role, value, taken, onPick);
  return b;
}
function renderSlots(popped = null) {
  const youIndex = ROLE_SLOTS.indexOf($("c-role").value);
  const allyTaken = new Set(Object.entries(custom.allies).filter(([i, v]) => v && +i !== youIndex).map(([, v]) => v));
  const enemyTaken = new Set(Object.values(custom.enemies).filter(Boolean));
  const allies = $("c-allies"), enemies = $("c-enemies");
  allies.innerHTML = enemies.innerHTML = "";
  ROLE_SLOTS.forEach((role, i) => {
    if (i === youIndex) {
      allies.append(el("div", { className: "slot you" }, el("div", { className: "portrait", textContent: "?" }), el("span", { className: "slot-name", textContent: "You" }), el("span", { className: "role-tag", textContent: ROLE_LABEL[role] })));
    } else {
      allies.append(slotButton(role, custom.allies[i], allyTaken, (x) => { custom.allies[i] = x; saveCustom(); renderSlots("a" + i); renderCustom(); }, popped === "a" + i));
    }
    enemies.append(slotButton(role, custom.enemies[i], enemyTaken, (x) => { custom.enemies[i] = x; saveCustom(); renderSlots("e" + i); renderCustom(); }, popped === "e" + i));
  });
}
function customCtx() {
  const youIndex = ROLE_SLOTS.indexOf($("c-role").value);
  return {
    rank: $("rank").value, mapId: mapSelect.value,
    side: SIDED.has(E.map[mapSelect.value].mode) ? $("c-side").value : null,
    allies: ROLE_SLOTS.map((_, i) => (i === youIndex ? null : custom.allies[i])).filter(Boolean),
    enemies: Object.values(custom.enemies).filter(Boolean),
  };
}
let lastMap = null;
function renderCustom(animateTitle = true) {
  const m = E.map[mapSelect.value];
  $("c-side").disabled = !SIDED.has(m.mode);
  if (lastMap !== m.id) {
    setBackdrop(m.id);
    mountMapArt(document.querySelector("#tab-custom .map-banner"), m.id);
    const t = $("c-title");
    t.textContent = m.name;
    if (animateTitle) { t.classList.remove("swap"); void t.offsetWidth; t.classList.add("swap"); }
    lastMap = m.id;
  }
  const ctx = customCtx();
  $("c-tags").innerHTML = "";
  $("c-tags").append(el("span", { className: "tag", textContent: m.mode }));
  if (ctx.side) $("c-tags").append(el("span", { className: "tag " + ctx.side, textContent: ctx.side === "attack" ? "Attacking" : "Defending" }));
  $("c-tags").append(el("span", { className: "tag", textContent: ctx.rank === "All" ? "All ranks" : ctx.rank }));

  const role = $("c-role").value;
  const poolName = $("c-pool").value;
  const pool = poolName ? pools[poolName] : null;
  const ranked = E.rankHeroes(ctx, { role });
  const max = Math.max(1, ...ranked.map((r) => Math.abs(r.score)));
  const mine = pool ? ranked.filter((r) => pool.includes(r.heroId)) : ranked;
  const grades = Object.fromEntries(mine.map((r) => [r.heroId, E.gradePick(r.heroId, ctx, role).grade]));
  $("c-hint").textContent = `${ctx.enemies.length} of 5 enemies set${ctx.side ? "" : ` · ${m.mode} has no attack or defense side`}. Click a hero to see why.`;
  $("c-results").innerHTML = "";
  if (!mine.length) $("c-results").append(el("p", { className: "hint", textContent: "No heroes of this role in the selected pool. Add some in My pools." }));
  mine.forEach((r, i) => $("c-results").append(resultCard(r, { open: i === 0, grade: grades[r.heroId], i, max })));
  $("c-best").innerHTML = "";
  ranked.slice(0, 3).forEach((r, i) => $("c-best").append(resultCard(r, { i, max })));
}
for (const [id, key] of [["c-map", "map"], ["c-side", "side"], ["c-role", "role"]])
  $(id).addEventListener("change", () => { custom[key] = $(id).value; saveCustom(); renderSlots(); renderCustom(); });
$("c-pool").addEventListener("change", () => { store.set("customPool", $("c-pool").value); renderCustom(); });

// ---------- challenge mode ----------
const DIFF = { easy: { choices: 4, mult: 1 }, normal: { choices: 8, mult: 1.5 }, hard: { choices: 99, mult: 2 } };
const POINTS = { A: 100, B: 70, C: 40, D: 15, F: 0 };
const game = store.get("game", { score: 0, streak: 0, best: 0, rounds: 0 });
$("g-role").value = store.get("gRole", "damage"); $("g-diff").value = store.get("gDiff", "normal");
function renderBoard(changed = []) {
  for (const k of ["score", "streak", "best", "rounds"]) {
    const n = $("g-" + k);
    if (changed.includes(k)) { countUp(n, game[k], { prefix: false, duration: 600 }); n.classList.remove("bump"); void n.offsetWidth; n.classList.add("bump"); }
    else { n.textContent = game[k]; n.dataset.value = game[k]; }
  }
  $("g-streak-box").classList.toggle("on-fire", game.streak >= 3);
  store.set("game", game);
}

function newRound(quiet = false) {
  store.set("gRole", $("g-role").value); store.set("gDiff", $("g-diff").value);
  const role = $("g-role").value;
  const diff = DIFF[$("g-diff").value];
  const m = pick(data.maps);
  const side = SIDED.has(m.mode) ? pick(["attack", "defense"]) : null;
  setBackdrop(m.id);
  // Each team has unique heroes, but the enemy team may mirror yours (as in the real game).
  // Teammates avoid heroes from your pool when possible, so they don't take your picks.
  const poolIds = pools[activePool] || [];
  const drawTeam = (avoid = new Set()) => {
    const used = new Set();
    return (r) => {
      const free = byRole(r).filter((x) => !used.has(x.id));
      const preferred = free.filter((x) => !avoid.has(x.id));
      const h = pick(preferred.length ? preferred : free);
      used.add(h.id);
      return h.id;
    };
  };
  const youIndex = ROLE_SLOTS.indexOf(role);
  const drawAlly = drawTeam(new Set(poolIds));
  const allies = ROLE_SLOTS.map((r, i) => (i === youIndex ? null : drawAlly(r)));
  const drawEnemy = drawTeam();
  const enemies = ROLE_SLOTS.map((r) => drawEnemy(r));
  const ctx = { rank: $("rank").value, mapId: m.id, side, allies: allies.filter(Boolean), enemies };
  const teammates = new Set(ctx.allies);
  let options = byRole(role).filter((h) => !teammates.has(h.id) && (!$("g-pool").checked || poolIds.includes(h.id))).map((h) => h.id);
  if (options.length < 2) options = byRole(role).filter((h) => !teammates.has(h.id)).map((h) => h.id);
  const ranked = E.rankHeroes(ctx, { role }).filter((r) => options.includes(r.heroId));
  let choices = shuffle(options).slice(0, diff.choices);
  if (!choices.includes(ranked[0].heroId)) choices[0] = ranked[0].heroId; // the best answer is always offered
  choices = shuffle(choices);

  const root = $("g-round");
  root.innerHTML = "";
  root.dataset.map = m.id;
  const minis = (ids) => el("div", { className: "minis" }, ids.map((id, i) => id
    ? el("div", { className: "mini", style: `--i:${i}` }, portrait(id), E.hero[id].name)
    : el("div", { className: "mini you", style: `--i:${i}` }, el("div", { className: "portrait", textContent: "?" }), "You")));
  const tags = el("div", { className: "tags" }, el("span", { className: "tag", textContent: m.mode }),
    side ? el("span", { className: "tag " + side, textContent: side === "attack" ? "Attacking" : "Defending" }) : null,
    el("span", { className: "tag", textContent: ctx.rank === "All" ? "All ranks" : ctx.rank }));
  const banner = el("div", { className: "panel map-banner" }, el("div", { className: "banner-text" }, el("div", { className: "big swap", textContent: m.name }), tags));
  root.append(banner);
  mountMapArt(banner, m.id);
  root.append(el("div", { className: "lineups" },
    el("div", { className: "panel lineup ally" }, el("h3", { textContent: "Your team" }), minis(allies)),
    el("div", { className: "panel lineup enemy" }, el("h3", { textContent: "Enemy team" }), minis(enemies))));
  root.append(el("div", { className: "pick-title" }, "Pick your ", el("span", { textContent: ROLE_LABEL[role].toLowerCase() })));
  const grid = el("div", { className: "choices" });
  choices.forEach((id, i) => {
    const b = el("button", { className: "choice", style: `--i:${i}` }, portrait(id), E.hero[id].name);
    b.dataset.id = id;
    b.onmouseenter = () => sfx.hover();
    b.onclick = () => reveal(id, ctx, role, choices, diff, grid);
    grid.append(b);
  });
  root.append(grid);
  roundState = "picking";
  if (!quiet) sfx.open();
}

let roundState = "idle"; // "picking" | "revealed"
function reveal(id, ctx, role, choices, diff, grid) {
  if (roundState !== "picking") return; // ignore repeat clicks / key presses
  roundState = "revealed";
  grid.querySelectorAll("button").forEach((b) => { b.disabled = true; b.blur(); });
  const ranked = E.rankHeroes(ctx, { role }).filter((r) => choices.includes(r.heroId));
  const best = ranked[0], worst = ranked[ranked.length - 1];
  const mine = ranked.find((r) => r.heroId === id);
  const ratio = (best.score - mine.score) / Math.max(1, best.score - worst.score);
  const grade = ratio <= 0.1 ? "A" : ratio <= 0.25 ? "B" : ratio <= 0.45 ? "C" : ratio <= 0.65 ? "D" : "F";
  const pts = Math.round(POINTS[grade] * diff.mult);
  const prevStreak = game.streak;
  game.rounds++; game.score += pts;
  game.streak = grade === "A" || grade === "B" ? game.streak + 1 : 0;
  game.best = Math.max(game.best, game.streak);

  // Lock the choices: highlight yours and the best one.
  grid.classList.add("locked");
  const pickedBtn = grid.querySelector(`[data-id="${id}"]`);
  pickedBtn.classList.add("picked");
  grid.querySelector(`[data-id="${best.heroId}"]`).classList.add("best");

  const max = Math.max(1, ...ranked.map((r) => Math.abs(r.score)));
  const root = $("g-round");
  const pos = ranked.findIndex((r) => r.heroId === id) + 1;
  const verdict = el("div", { className: "panel verdict shake" }, el("div", { className: "grade " + grade, textContent: grade }),
    el("div", {}, el("div", { className: "title", textContent: `${E.hero[id].name}: #${pos} of ${ranked.length} · +${pts} points` }),
      el("div", { className: "hint", textContent: id === best.heroId ? "That's the best pick here. Nice read!" : `Best pick was ${E.hero[best.heroId].name} (${best.score > 0 ? "+" : ""}${best.score} vs your ${mine.score > 0 ? "+" : ""}${mine.score}).` })));
  const next = el("button", { className: "primary next-btn", textContent: "Next round" });
  next.onclick = goNext;
  verdict.append(el("div", { className: "next-wrap" }, next, el("div", { className: "kbd-hint", textContent: "or press Space" })));
  const rest = [
    el("div", { className: "section-label", textContent: "Your pick" }), resultCard(mine, { open: true, grade, max }),
    id !== best.heroId ? el("div", { className: "section-label", textContent: "Best pick" }) : null,
    id !== best.heroId ? resultCard(best, { open: true, grade: "A", i: 1, max }) : null,
    el("div", { className: "section-label", textContent: "All choices ranked" }),
    ...ranked.map((r, i) => resultCard(r, { i: i + 2, max })),
  ].filter(Boolean);
  root.append(verdict, ...rest);

  setTimeout(() => {
    sfx.grade(grade);
    renderBoard(["score", "rounds", "streak", "best"].filter((k) => k !== "best" || game.best !== prevStreak));
    floatText(pickedBtn, `+${pts}`);
    if (grade === "A") { const r = verdict.getBoundingClientRect(); confetti(r.left + 60, r.top + 40); }
    if (game.streak >= 3 && game.streak > prevStreak) setTimeout(sfx.streak, 350);
  }, 120);
  verdict.scrollIntoView({ behavior: "smooth", block: "center" });
}
function goNext() { sfx.click(); newRound(); scrollTo({ top: 0, behavior: "smooth" }); }
$("g-new").onclick = () => { sfx.click(); newRound(); };
// Space (or Enter) starts the next round once a pick is revealed.
addEventListener("keydown", (e) => {
  if (!$("tab-challenge").classList.contains("active") || document.querySelector(".modal")) return;
  if (e.target.matches?.("input, select, textarea")) return;
  if ((e.code === "Space" || e.key === "Enter") && roundState === "revealed") { e.preventDefault(); goNext(); }
  else if (e.code === "Space" && roundState === "picking") e.preventDefault(); // never re-trigger a focused hero
});
document.querySelector('[data-tab="challenge"]').addEventListener("click", () => setBackdrop($("g-round").dataset.map || mapSelect.value));
document.querySelector('[data-tab="custom"]').addEventListener("click", () => { lastMap = null; renderCustom(); });

// ---------- init ----------
refreshPoolSelects();
renderPoolGrid();
renderSlots();
renderCustom();
renderBoard();
newRound(true);
setBackdrop(mapSelect.value);
movePill();
