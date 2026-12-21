import { createEngine } from "./engine.js?v=27";
import { analyzePool } from "./analysis.js?v=27";
import { setBackdrop, resizeScene, countUp, confetti, floatText, sfx, isMuted, setMuted, perfectRead, getVolume, setVolume } from "./fx.js?v=27";
import { enhanceAll, enhanceSelect } from "./select.js?v=27";
import { readKit, headToHead, SUBROLE_JOB, ROLE_JOB_FALLBACK, STYLE_DETAIL, styleProfile, mapTips, mapFit } from "./kit.js?v=27";
import { rankPerks } from "./perks.js?v=27";
import { authConfigured, watchSession, sendMagicLink, signOut, isDevUser, getClient, bumpUsage } from "./auth.js?v=27";

// Set to false to replace Blizzard portraits with role-colored initial badges (for publishing).
const USE_PORTRAITS = true;

const ROLE_SLOTS = ["tank", "damage", "damage", "support", "support"];
const ROLE_LABEL = { tank: "Tank", damage: "Damage", support: "Support" };
const SIDED = new Set(["Escort", "Hybrid"]);
const FACTOR_LABEL = { rank: "Rank", map: "Map", counters: "Matchups", synergy: "Duos", style: "Comp", side: "Side" };
// Labels for factors that only some rounds have (Swap rounds add "Stay").
const factorName = (k) => FACTOR_LABEL[k] ?? { stay: "Stay" }[k] ?? k;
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
  set: (k, v) => { try { localStorage.setItem("owpa." + k, JSON.stringify(v)); } catch {} storeHook?.(k); },
};
let storeHook = null; // account sync listens here

// All data files load at once (they used to load one after another, a network round trip each).
const [data, mapImages, prevStats, perkData, mapTraits, wiki] = await Promise.all([
  fetch("data/ow-data.json").then((r) => r.json()),
  fetch("data/map-images.json").then((r) => r.json()).catch(() => ({})),
  fetch("data/prev-stats.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
  fetch("data/perks.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
  fetch("data/map-traits.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  fetch("data/wiki-matchups.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
]);
data.wiki = wiki; // see engine matchup()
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
  // A 144px copy from data/portraits (about 8 KB, scripts/fetch_portraits.py) instead of Blizzard's
  // 256px PNG (about 190 KB). A hero without a copy yet falls back to Blizzard's image, then to a badge.
  const img = el("img", { className: "portrait", src: `data/portraits/${id}.webp`, alt: "", loading: "lazy", decoding: "async" }); // the name is always shown beside it
  img.onerror = () => { if (img.src !== h.portrait) img.src = h.portrait; else img.replaceWith(badge()); };
  return img;
}

// ---------- map pictures (crossfading slideshow inside a banner) ----------
// Phones get a smaller picture (faster, and less memory); big screens get 1280px.
const ART_W = Math.min(1280, Math.max(640, Math.ceil((Math.min(screen.width, innerWidth || screen.width) * Math.min(2, devicePixelRatio || 1)) / 160) * 160));
const sized = (u, w = ART_W) => u + "/revision/latest/scale-to-width-down/" + w;
// If the resized copy fails (blocked, timed out, missing), try the original file once before giving up.
function artImg(u, props = {}, onGiveUp = null) {
  const img = el("img", { alt: "", referrerPolicy: "no-referrer", decoding: "async", ...props });
  img.onerror = () => {
    if (!img.dataset.retried) { img.dataset.retried = "1"; img.src = u; return; }
    onGiveUp ? onGiveUp(img) : img.remove();
  };
  return img;
}
let slideTimers = new Map();
// ---------- objective guide (shows where the fights happen on each map) ----------
const CONTROL_POINTS = {
  "antarctic-peninsula": ["Icebreaker", "Labs", "Sublevel"], busan: ["Downtown", "Sanctuary", "MEKA Base"],
  ilios: ["Lighthouse", "Ruins", "Well"], "lijiang-tower": ["Night Market", "Garden", "Control Center"],
  nepal: ["Village", "Shrine", "Sanctum"], oasis: ["City Center", "Gardens", "University"], samoa: ["Downtown", "Beach", "Volcano"],
};
const OBJECTIVES = {
  Escort: { steps: ["Checkpoint 1", "Checkpoint 2", "Final stop"], kind: "payload",
    attack: "Escort the payload through 2 checkpoints to the end. Fights happen around the cart and at each choke in front of it.",
    defense: "Stop the payload. Hold the chokes ahead of each checkpoint, since the attackers have to walk through them." },
  Hybrid: { steps: ["Point A", "Checkpoint 1", "Final stop"], kind: "payload", first: "capture",
    attack: "Capture Point A first, then escort the payload through the streets to 2 more checkpoints.",
    defense: "Hold Point A as long as you can, then fall back and fight around the payload at each choke." },
  Control: { kind: "control",
    any: "Best of 3 rounds on small points. Take the point, hold it to 100%. Fights are on and around the point the whole time." },
  Push: { steps: ["Their base", "Robot starts in the middle", "Your base"], kind: "push",
    any: "One robot in the middle. Stand near it to push it toward the enemy side. Fights move back and forth along one long street." },
  Flashpoint: { steps: ["1", "2", "3", "4", "5"], kind: "flash",
    any: "Five points spread around the map, one opens at a time. First team to take 3 wins, so fast rotations matter." },
};
function objectiveGuide(m, side) {
  const o = OBJECTIVES[m.mode];
  if (!o) return null;
  const node = (t, i, extra = "") => el("div", { className: "obj-node " + extra, style: `--i:${i}` }, el("i"), el("span", { textContent: t }));
  let steps;
  if (o.kind === "control") steps = (CONTROL_POINTS[m.id] || ["Round 1", "Round 2", "Round 3"]).map((t, i) => node(t, i, "ctrl"));
  else steps = o.steps.map((t, i) => node(t, i, (o.first && i === 0 ? "cap " : "") + (o.kind === "push" && i === 1 ? "mid" : "")));
  const text = o.any || o[side] || o.attack;
  return el("div", { className: "obj obj-" + o.kind },
    el("div", { className: "obj-track" }, steps),
    el("div", { className: "obj-text" }, side && !o.any ? el("b", { textContent: side === "attack" ? "Attacking: " : "Defending: " }) : null, text));
}
function mountMapArt(banner, mapId) {
  banner.querySelector(".map-art")?.remove();
  banner.querySelector(".thumbs")?.remove();
  clearInterval(slideTimers.get(banner));
  const urls = mapImages[mapId] || [];
  if (!urls.length) return;
  const art = el("div", { className: "map-art" });
  // Only the first picture loads right away; the others load just before they're shown.
  // A picture that can't load is skipped, so the banner never sits empty while another one works.
  const dead = new Set();
  const imgs = urls.map((u, i) => artImg(u, { className: i === 0 ? "on" : "", fetchPriority: i === 0 ? "high" : "low" }, () => {
    dead.add(i);
    if (cur === i && dead.size < urls.length) show(next(i));
  }));
  const load = (i) => { if (!imgs[i].src) imgs[i].src = sized(urls[i]); };
  const next = (i) => { let k = i; do k = (k + 1) % urls.length; while (dead.has(k) && k !== i); return k; };
  load(0);
  art.append(...imgs);
  banner.prepend(art);
  let cur = 0;
  const show = (i) => {
    cur = i;
    load(i); load(next(i));
    imgs.forEach((im, k) => im.classList.toggle("on", k === i));
    thumbs.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
  };
  const thumbs = el("div", { className: "thumbs" }, urls.map((u, i) => {
    const b = el("button", { className: i === 0 ? "on" : "", ariaLabel: `Map picture ${i + 1}` },
      artImg(u, { src: sized(u, 160), loading: "lazy" }, () => { b.hidden = true; }));
    b.onclick = () => { sfx.click(); show(i); clearInterval(slideTimers.get(banner)); };
    return b;
  }));
  if (urls.length > 1) {
    banner.append(thumbs);
    // Only advance while the banner is on screen: hidden tabs and old rounds don't keep repainting.
    const timer = setInterval(() => {
      if (!banner.isConnected) { clearInterval(timer); slideTimers.delete(banner); return; }
      if (document.hidden || !banner.offsetParent) return;
      show(next(cur));
    }, 6000);
    slideTimers.set(banner, timer);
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
    document.querySelectorAll("nav button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    b.classList.add("active");
    $("tab-" + b.dataset.tab).classList.add("active");
    movePill();
  })
);
addEventListener("resize", movePill);
// The page background is one still picture (fx.js), repainted only when the window's shape changes.
setBackdrop(null);
{ let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(resizeScene, 250); }); }
document.fonts?.ready.then(movePill);

for (const t of data.tiers) $("rank").append(el("option", { value: t, textContent: t === "All" ? "All ranks" : t === "Grandmaster" ? "Grandmaster+" : t }));
$("rank").value = store.get("rank", "All");
$("rank").addEventListener("change", () => { sfx.click(); store.set("rank", $("rank").value); renderCustom(); });

const soundBtn = $("sound");
// The sound button opens a small panel with a volume slider and a mute switch.
const soundPop = el("div", { className: "panel sound-pop", hidden: true });
const volSlider = el("input", { type: "range", min: "0", max: "100", step: "1", value: String(Math.round(getVolume() * 100)), ariaLabel: "Volume" });
const volVal = el("b", { className: "vol-val" });
const muteBtn = el("button", { className: "mute-btn" });
const paintSound = () => {
  const off = isMuted() || getVolume() === 0;
  soundBtn.innerHTML = off ? ICON.off : ICON.on; soundBtn.title = off ? "Sound off" : `Volume ${Math.round(getVolume() * 100)}%`;
  volVal.textContent = isMuted() ? "Muted" : Math.round(getVolume() * 100) + "%";
  muteBtn.textContent = isMuted() ? "Unmute" : "Mute";
  volSlider.style.setProperty("--fill", volSlider.value + "%");
};
volSlider.oninput = () => { setVolume(volSlider.value / 100); if (isMuted() && volSlider.value > 0) setMuted(false); paintSound(); };
volSlider.onchange = () => sfx.select();
muteBtn.onclick = () => { setMuted(!isMuted()); paintSound(); sfx.select(); };
soundPop.append(el("div", { className: "sound-row" }, el("span", { textContent: "Volume" }), volVal), volSlider, muteBtn);
document.body.append(soundPop);
const placePop = () => { const r = soundBtn.getBoundingClientRect(); soundPop.style.top = r.bottom + 8 + "px"; soundPop.style.right = Math.max(8, innerWidth - r.right) + "px"; };
soundBtn.onclick = (e) => { e.stopPropagation(); soundPop.hidden = !soundPop.hidden; if (!soundPop.hidden) { placePop(); sfx.click(); } };
document.addEventListener("pointerdown", (e) => { if (!soundPop.hidden && !soundPop.contains(e.target) && !soundBtn.contains(e.target)) soundPop.hidden = true; });
addEventListener("keydown", (e) => { if (e.key === "Escape") soundPop.hidden = true; });
addEventListener("resize", () => { if (!soundPop.hidden) placePop(); });
paintSound();

$("footer").innerHTML = `Data snapshot ${data.meta.builtAt}. Win, pick and ban rates: <a href="${data.meta.sources[0]}" target="_blank" rel="noopener">Blizzard hero stats</a> (Competitive, PC, Americas).
  Counters, duos and play style: <a href="${data.meta.sources[1]}" target="_blank" rel="noopener">Counterwatch</a>.<br>Attack/defense advice is a rule of thumb, not stats. Map pictures and skins from the <a href="https://overwatch.fandom.com/" target="_blank" rel="noopener">Overwatch Wiki</a>. Not affiliated with Blizzard.`;

// Soft click on every button and select.
document.addEventListener("pointerdown", (e) => { if (e.target.closest("select")) sfx.click(); });

// ---------- account sync ----------
// When signed in, pools, priority stars, history, Infinite bests, today's dailies and your board name are
// saved to your account (Supabase table user_state, readable and writable only by you), so they follow you
// between devices. Each key keeps the newer copy; history and dailies are merged.
const SYNC_KEYS = ["pools", "activePool", "poolPriority", "history", "infiniteBest", "dailies", "profile", "dailyLog", "pickLog", "practice", "rating", "achievements", "stats", "settings"];
const syncTimes = () => store.get("syncTimes", {});
let syncUser = null, syncTimer = null, syncApplying = false;
storeHook = (k) => {
  if (!SYNC_KEYS.includes(k) || syncApplying) return;
  const t = syncTimes(); t[k] = Date.now();
  try { localStorage.setItem("owpa.syncTimes", JSON.stringify(t)); } catch {}
  if (syncUser) { clearTimeout(syncTimer); syncTimer = setTimeout(pushSync, 1500); }
};
const localSnapshot = () => Object.fromEntries(SYNC_KEYS.map((k) => [k, { v: store.get(k, null), t: syncTimes()[k] || 0 }]));
function mergeKey(k, mine, theirs) {
  if (!theirs || theirs.v == null) return mine;
  if (!mine || mine.v == null) return theirs;
  if (k === "history") { // keep every round from both devices, newest first
    const seen = new Set(), all = [...mine.v, ...theirs.v].filter((h) => !seen.has(h.t) && seen.add(h.t)).sort((a, b) => b.t - a.t).slice(0, 25);
    return { v: all, t: Math.max(mine.t, theirs.t) };
  }
  if (k === "dailyLog") { // every day from both devices; per daily, the one with more rounds played
    const v = structuredClone(mine.v);
    for (const [day, modes] of Object.entries(theirs.v)) for (const [m, x] of Object.entries(modes)) if (!v[day]?.[m] || x.g.length > v[day][m].g.length) (v[day] ||= {})[m] = x;
    return { v, t: Math.max(mine.t, theirs.t) };
  }
  if (k === "pickLog") { // every round from both devices
    const seen = new Set(), all = [...mine.v, ...theirs.v].filter((r) => !seen.has(r.t) && seen.add(r.t)).sort((a, b) => a.t - b.t).slice(-PICK_LOG_MAX);
    return { v: all, t: Math.max(mine.t, theirs.t) };
  }
  if (k === "dailies") { // per daily, keep the one with more rounds played
    const v = { ...mine.v };
    for (const [key, d] of Object.entries(theirs.v)) if (!v[key] || d.grades.length > v[key].grades.length) v[key] = d;
    return { v, t: Math.max(mine.t, theirs.t) };
  }
  if (k === "achievements") { // every badge from both devices, with the earlier unlock time
    const v = { ...theirs.v };
    for (const [id, t] of Object.entries(mine.v)) v[id] = Math.min(t, v[id] ?? t);
    return { v, t: Math.max(mine.t, theirs.t) };
  }
  if (k === "rating" || k === "stats") { // the copy with more rounds behind it
    const n = (x) => x.v.n ?? x.v.graded ?? 0;
    return n(theirs) > n(mine) ? theirs : mine;
  }
  if (k === "infiniteBest") { // per difficulty and role, keep the better run
    const v = { ...mine.v };
    for (const [key, r] of Object.entries(theirs.v)) if (!v[key] || r.rounds > v[key].rounds || (r.rounds === v[key].rounds && r.score > v[key].score)) v[key] = r;
    return { v, t: Math.max(mine.t, theirs.t) };
  }
  return theirs.t > mine.t ? theirs : mine;
}
async function pushSync() {
  const sb = await getClient();
  if (!sb || !syncUser) return;
  const { error } = await sb.from("user_state").upsert({ user_id: syncUser, data: localSnapshot(), updated_at: new Date().toISOString() });
  paintSyncStatus(error ? `Couldn't sync: ${error.message}` : `Synced ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`);
}
async function pullSync(userId) {
  const sb = await getClient();
  const { data: row, error } = await sb.from("user_state").select("data").eq("user_id", userId).maybeSingle();
  if (error) { paintSyncStatus(`Couldn't sync: ${error.message}`); return; }
  const mine = localSnapshot(), theirs = row?.data || {};
  let changed = false;
  syncApplying = true;
  const t = syncTimes();
  for (const k of SYNC_KEYS) {
    const m = mergeKey(k, mine[k], theirs[k]);
    if (JSON.stringify(m.v) !== JSON.stringify(mine[k].v)) { store.set(k, m.v); changed = true; }
    t[k] = m.t;
  }
  syncApplying = false;
  try { localStorage.setItem("owpa.syncTimes", JSON.stringify(t)); } catch {}
  await pushSync();
  // Simplest way to show merged pools and history everywhere: reload once (only when something changed).
  if (changed && !sessionStorage.getItem("owpa.syncReloaded")) { sessionStorage.setItem("owpa.syncReloaded", "1"); location.reload(); }
}
let syncStatus = "";
function paintSyncStatus(text) { syncStatus = text; const n = document.querySelector(".sync-status"); if (n) n.textContent = text; }
function onSessionForSync(s) {
  const id = s?.user?.id || null;
  if (id === syncUser) return;
  syncUser = id;
  if (id) pullSync(id).catch((e) => paintSyncStatus(`Couldn't sync: ${e.message || e}`));
}

// ---------- account + dev mode ----------
// Sign in with an email link (Supabase). Dev mode is only offered to accounts with the "dev" role
// (app_metadata.role, set in Supabase). It adds engine details, like why each Daily pick ranks above the next.
let session = null, devMode = false;
// Dev tools also open on a local server with ?dev in the address, for testing without an account.
const localDev = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("dev");
const devAllowed = () => localDev || isDevUser(session);
const accountBtn = el("button", { className: "account-btn", id: "account", textContent: "Sign in", title: "Sign in or out" });
const devBadge = el("button", { className: "dev-badge", textContent: "DEV", title: "Dev mode is on. Click to turn it off.", hidden: true });
document.querySelector(".header-right").prepend(devBadge, accountBtn);
accountBtn.hidden = !authConfigured;
const paintDev = () => {
  const allowed = devAllowed();
  devMode = allowed && store.get("dev", true); // on by default for dev accounts; turn it off in the account menu
  devBadge.hidden = !devMode; document.body.classList.toggle("dev", devMode);
  devBadge.title = "Dev: today's daily answers";
  const b = $("d-dev"); if (b) b.hidden = !devMode;
};
function setDev(on) { store.set("dev", on); paintDev(); sfx.select(); } // the per-round ladder takes effect from the next round
devBadge.onclick = () => { sfx.click(); openDevDaily(); };
$("d-dev").onclick = () => { sfx.click(); openDevDaily(); };
function paintAccount() {
  const email = session?.user?.email;
  accountBtn.textContent = email ? email[0].toUpperCase() : "Sign in";
  accountBtn.classList.toggle("signed-in", !!email);
  accountBtn.setAttribute("aria-label", email ? `Signed in as ${email}` : "Sign in");
  paintDev();
}
accountBtn.onclick = () => { sfx.click(); openAccount(); };
function openAccount() {
  const box = el("div", { className: "account" });
  let close = () => {};
  const email = session?.user?.email;
  if (!email) {
    const input = el("input", { type: "email", required: true, placeholder: "you@example.com", autocomplete: "email", ariaLabel: "Email" });
    const send = el("button", { className: "primary", type: "submit", textContent: "Email me a sign-in link" });
    const msg = el("p", { className: "hint", ariaLive: "polite" });
    const form = el("form", { className: "account-form" }, input, send);
    form.onsubmit = async (e) => {
      e.preventDefault();
      send.disabled = true; msg.textContent = "Sending...";
      try { await sendMagicLink(input.value.trim()); msg.textContent = "Check your inbox and open the link on this device to finish signing in."; sfx.select(); }
      catch (err) { msg.textContent = `Couldn't send the link: ${err.message || err}`; send.disabled = false; }
    };
    box.append(el("h2", {}, "Sign ", el("span", { textContent: "in" })),
      el("p", { className: "hint", textContent: "No password. We email you a one-time link. Your pools and history stay in this browser." }), form, msg);
    close = openModal(box, "account-sheet");
    setTimeout(() => input.focus(), 50);
    return;
  }
  const rows = [el("p", {}, "Signed in as ", el("b", { textContent: email }))];
  if (devAllowed()) {
    const t = el("label", { className: "check dev-toggle" }, el("input", { type: "checkbox", checked: devMode }), " Dev mode: show engine details, like why each Daily pick ranks above the next");
    t.firstChild.onchange = (e) => setDev(e.target.checked);
    rows.push(el("div", { className: "panel dev-panel" }, el("span", { className: "dev-tag", textContent: "DEV" }), t));
  }
  // Name and friend group for the daily leaderboard (saved with your account).
  const prof = store.get("profile", {});
  const nameIn = el("input", { value: prof.name || "", maxLength: 20, placeholder: "e.g. ari", ariaLabel: "Board name" });
  const groupIn = el("input", { value: prof.group || "", maxLength: 12, placeholder: "e.g. K7Q2XM", ariaLabel: "Friend group code" });
  const newCode = el("button", { type: "button", textContent: "New code" });
  newCode.onclick = () => { groupIn.value = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join(""); saveProf(); };
  const saveProf = () => { store.set("profile", { name: nameIn.value.trim().slice(0, 20), group: groupIn.value.trim().toUpperCase().slice(0, 12) }); groupIn.value = groupIn.value.trim().toUpperCase(); };
  nameIn.onchange = saveProf; groupIn.onchange = saveProf;
  rows.push(el("div", { className: "panel board-prof" },
    el("b", { textContent: "Daily leaderboard" }),
    el("label", {}, "Your name on the board", nameIn),
    el("label", {}, "Friend group code", el("div", { className: "row" }, groupIn, newCode)),
    el("p", { className: "hint", textContent: "Share your group code with friends. Everyone with the same code shows up on your group's board." })));
  rows.push(el("p", { className: "hint sync-status", textContent: syncStatus || "Your pools, history and bests sync to this account." }));
  const out = el("button", { textContent: "Sign out" });
  out.onclick = async () => { out.disabled = true; await signOut().catch(() => {}); close(); };
  box.append(el("h2", {}, "Your ", el("span", { textContent: "account" })), ...rows, el("div", { className: "row" }, out));
  close = openModal(box, "account-sheet");
}
paintAccount();
if (authConfigured) watchSession((s) => { session = s; paintAccount(); onSessionForSync(s); }).catch(() => { accountBtn.title = "Sign-in is unavailable right now"; });

// ---------- pools ----------
let pools = store.get("pools", null) || { "My pool": heroes.map((h) => h.id) };
// Clean saved pools: drop ids of heroes that no longer exist and any duplicates.
for (const n of Object.keys(pools)) pools[n] = [...new Set((pools[n] || []).filter((id) => heroes.some((h) => h.id === id)))];
let activePool = store.get("activePool", Object.keys(pools)[0]);
if (!pools[activePool]) activePool = Object.keys(pools)[0];
const savePools = () => { store.set("pools", pools); store.set("activePool", activePool); refreshPoolSelects(); };
// There is one active pool for the whole site. Every pool dropdown (Custom, Challenge, Pool report,
// My pools) shows and changes the same one, so a mode can never quietly use a different pool.
function refreshPoolSelects() {
  for (const id of ["p-select", "c-pool", "g-pool", "r-pool"]) {
    const sel = $(id);
    if (!sel) continue;
    sel.innerHTML = "";
    if (id === "c-pool") sel.append(el("option", { value: "", textContent: "All heroes" }));
    for (const n of Object.keys(pools)) sel.append(el("option", { value: n, textContent: `${n} (${(pools[n] || []).length})` }));
    sel.value = id === "c-pool" && store.get("customAll", false) ? "" : activePool;
  }
}
function setActivePool(n) {
  if (!pools[n] || n === activePool) { refreshPoolSelects(); return; }
  activePool = n; savePools(); refreshPoolSelects(); renderPoolGrid(); renderCustom(false);
  if (isActive("challenge")) newRound("challenge", true);
  if (isActive("report")) renderReport();
  if (isActive("maps")) renderBestByMap();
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
$("p-select").onchange = () => setActivePool($("p-select").value);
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
// Turns "**bold**" markers into <b> without using innerHTML.
function rich(text) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? el("b", { textContent: part }) : part));
}
function factorBody(f) {
  return el("div", { className: "f-body" },
    el("div", { className: "f-head", textContent: f.headline ?? f.text }),
    f.details?.length ? el("ul", { className: "f-details" }, f.details.map((d) => el("li", {}, ...rich(d)))) : null);
}
function factorList(r) {
  return el("div", { className: "factors-wrap" }, el("ul", { className: "factors" }, r.factors.map((f, j) =>
    el("li", { className: f.tone, style: `--j:${j}` },
      el("span", { className: "pts", textContent: (f.points > 0 ? "+" : "") + f.points }),
      el("span", { className: "key", textContent: factorName(f.key) }),
      factorBody(f)))));
}
function resultCard(r, { open = false, grade = null, i = 0, max = null, why = null } = {}) {
  const h = E.hero[r.heroId];
  const score = el("div", { className: "score " + (r.score >= 0 ? "pos" : "neg"), textContent: "0" });
  const chev = el("span"); chev.innerHTML = ICON.chev;
  const meter = max ? el("div", { className: "meter" }, el("i", { style: `width:${Math.max(4, Math.min(100, ((r.score + max) / (2 * max)) * 100))}%` })) : null;
  const head = el("div", { className: "card-head" },
    grade ? el("div", { className: "grade " + grade, textContent: grade }) : null,
    heroLink(r.heroId), el("div", { className: "name", textContent: h.name }), meter, score, chev.firstChild);
  const body = factorList(r);
  if (why) {
    const btn = el("button", { className: "why-btn", textContent: `Why not ${h.name}? What would make them the best pick` });
    btn.onclick = (e) => { e.stopPropagation(); whyNot(r.heroId, why); };
    body.firstChild.append(el("li", { className: "why-row" }, btn));
  }
  const card = el("div", { className: "panel card" + (open ? " open" : ""), style: `--i:${i}` }, head, body);
  head.onclick = () => { card.classList.toggle("open"); sfx.click(); };
  countWhenSeen(card, score, r.score, i * 55 + 100);
  return card;
}
// Choice cards below the fold appear without their slide-in: nobody sees it, and ~50 cards animating at
// once in a ban round kept the browser busy for most of a second.
function skipHiddenEntrances(nodes) {
  if (!("IntersectionObserver" in window) || !nodes.length) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (!e.isIntersecting) e.target.style.animation = "none";
    io.disconnect();
  });
  nodes.forEach((n) => io.observe(n));
}
// Score count-ups run only once the card is on screen. A ranked list has up to ~50 cards, and counting
// them all at once (most of them off screen) re-laid out the page on every frame for most of a second.
const countIO = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { countIO.unobserve(e.target); counting.delete(e.target); const { node, target, delay } = e.target._count; setTimeout(() => countUp(node, target), delay); }
}) : null;
const counting = new Set();
// Watches the card, not the number: cards off screen skip layout (content-visibility), so the number inside
// has no box to watch until then.
function countWhenSeen(card, node, target, delay) {
  if (!countIO) return setTimeout(() => countUp(node, target), delay);
  // Forget cards from past rounds (new cards aren't on the page yet while they're built, so give them time).
  const now = Date.now();
  for (const c of counting) if (!c.isConnected && now - c._count.at > 5000) { countIO.unobserve(c); counting.delete(c); }
  card._count = { node, target, delay, at: now };
  counting.add(card);
  countIO.observe(card);
}

// Portrait that opens the hero page (used inside cards).
function heroLink(id) {
  const p = portrait(id);
  const b = el("span", { className: "hero-link", title: `About ${E.hero[id].name}`, ariaLabel: `About ${E.hero[id].name}`, tabIndex: 0, role: "button" }, p);
  const open = (e) => { e.stopPropagation(); openHeroSheet(id); };
  b.onclick = open;
  b.onkeydown = (e) => (e.key === "Enter" || e.key === " ") && open(e);
  return b;
}

// ---------- hero guides (abilities + written tips from the Overwatch Wiki, CC BY-SA) ----------
var guideCache = new Map();
function loadGuide(id) {
  if (!guideCache.has(id)) guideCache.set(id, fetch(`data/guides/${id}.json?v=1`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return guideCache.get(id);
}
// Written matchup tip between two heroes; the wiki writes it on either hero's page.
async function wikiTip(a, b, kind = "vs") {
  const [ga, gb] = await Promise.all([loadGuide(a), loadGuide(b)]);
  const t = ga?.[kind]?.[b] || gb?.[kind]?.[a];
  return t ? { ...t, source: (ga?.[kind]?.[b] ? ga : gb).source, other: ga?.[kind]?.[b] ? null : b } : null;
}
var ROLE_JOB = {
  tank: "Make space for your team: take the first fight, soak damage, and step back to cover between cooldowns.",
  damage: "Pressure and find picks: secure eliminations (supports first when you can) and fight from the space your tank makes.",
  support: "Keep your team alive and add damage when it's safe. Stand where you can see your team but enemies can't easily reach you.",
};
var STYLE_TIP = {
  poke: "Play from range: take high ground and off-angles, chip the enemy before the fight, and avoid getting dragged into brawls.",
  rush: "Stick with your team: walk in together behind your tank, fight up close, and commit at the same time.",
  dive: "Wait for your team's dive, then jump the same isolated target together, and pull back to reset between engages.",
};
var firstPara = (t) => t.split("\n\n")[0];
function tipBlock(text, more) {
  const paras = text.split("\n\n");
  const box = el("div", { className: "tip" }, el("p", { textContent: paras[0] }));
  if (paras.length > 1) {
    const rest = el("div", { className: "tip-more", hidden: true }, paras.slice(1).map((p) => el("p", { textContent: p })));
    const btn = el("button", { className: "link-btn", textContent: more || "Read more" });
    btn.onclick = () => { rest.hidden = !rest.hidden; btn.textContent = rest.hidden ? more || "Read more" : "Show less"; };
    box.append(rest, btn);
  }
  return box;
}
const KIT_LABEL = { mobility: "Mobility", cc: "Crowd control", block: "Blocks projectiles", barrier: "Barrier", antiheal: "Anti-heal", heal: "Healing", flight: "Flight", stealth: "Stealth" };
const kitCache = new Map();
async function kitOf(id) { if (!kitCache.has(id)) kitCache.set(id, readKit(await loadGuide(id))); return kitCache.get(id); }
const cap = (t) => t[0].toUpperCase() + t.slice(1);
async function fillHowToPlay(box, id) {
  const h = E.hero[id];
  const g = await loadGuide(id);
  const kit = readKit(g);
  const prof = styleProfile(h);
  box.innerHTML = "";
  const job = SUBROLE_JOB[h.subrole] || ROLE_JOB_FALLBACK[h.role];
  const weaponKind = kit.weapon.beam ? "beam" : kit.weapon.melee ? "melee" : kit.weapon.projectile ? "projectile" : kit.weapon.hitscan ? "hitscan" : null;
  const tools = Object.entries(KIT_LABEL).filter(([k]) => kit.tags[k]?.length).map(([k, label]) => el("span", { className: "kit-chip " + k }, el("small", { textContent: label }), kit.tags[k].map((t) => t.name).join(", ")));
  box.append(el("h3", { textContent: `How to play ${h.name}` }),
    el("div", { className: "htp-cards" },
      el("div", { className: "htp-card job" },
        el("div", { className: "htp-title" }, el("span", { className: "htp-icon", textContent: { tank: "🛡", damage: "⚔", support: "✚" }[h.role] }),
          el("div", {}, el("b", { textContent: "Your job" }), el("small", { textContent: `${ROLE_LABEL[h.role]} · ${cap(h.subrole)}` }))),
        el("ul", { className: "htp" }, [ROLE_JOB[h.role], ...job].map((t) => el("li", { textContent: t })))),
      prof ? el("div", { className: "htp-card style" },
        el("div", { className: "htp-title" }, el("span", { className: "htp-icon", textContent: { poke: "◎", rush: "➜", dive: "⤵" }[prof.main] }),
          el("div", {}, el("b", { textContent: "Play style" }), el("small", { textContent: STYLE_DETAIL[prof.main].label + (prof.second ? ` with some ${STYLE_DETAIL[prof.second].label.toLowerCase()}` : "") }))),
        el("div", { className: "style-dots" }, Object.entries(prof.values).map(([k, v]) => el("div", { className: "sdot" + (k === prof.main ? " main" : "") },
          el("span", { textContent: STYLE_DETAIL[k].label.replace(" (brawl)", "") }), el("div", { className: "meter" }, el("i", { style: `width:${v}%` }))))),
        el("p", { className: "htp-line", textContent: `${h.name} ${STYLE_DETAIL[prof.main].line}${prof.second ? `, and can also play ${prof.second === "rush" ? "a brawl" : prof.second} when the team needs it` : ""}.` }),
        el("ul", { className: "htp" }, STYLE_DETAIL[prof.main].tips.map((t) => el("li", { textContent: t })),
          prof.second ? el("li", { textContent: `When you switch to ${STYLE_DETAIL[prof.second].label.toLowerCase()}: ${STYLE_DETAIL[prof.second].tips[0].toLowerCase()}` }) : null)) : null),
    tools.length || kit.weaponName ? el("div", { className: "kit-row" }, el("small", { className: "kit-label", textContent: "Key tools" }),
      el("span", { className: "kit-chip weapon" }, el("small", { textContent: weaponKind ? `Weapon · ${weaponKind}` : "Weapon" }), kit.weaponName), ...tools) : null);
  if (g?.abilities?.length) {
    box.append(el("h3", { textContent: "Abilities" }),
      el("div", { className: "abil" }, g.abilities.map((ab) => el("div", { className: "ab" },
        el("div", { className: "ab-top" }, el("b", { textContent: ab.name }), ab.key ? el("span", { className: "ab-key", textContent: ab.key }) : ab.type ? el("span", { className: "ab-key", textContent: ab.type }) : null),
        el("span", { textContent: ab.desc })))));
  }
  const pbox = perkBox(id, perkCtx(), {});
  if (pbox) box.append(el("h3", { textContent: "Best perks overall" }), el("p", { className: "hint", textContent: `With no teams or map set. Compare and Custom show the best perk for a matchup or a game.` }), pbox);
  const vs = Object.entries(g?.vs || {}).filter(([oid]) => E.hero[oid]);
  if (vs.length) {
    const list = el("div", { className: "mtips" });
    const sortSel = el("select", { ariaLabel: "Sort matchup tips" }, el("option", { value: "priority", textContent: "Priority" }), el("option", { value: "az", textContent: "A to Z" }), el("option", { value: "role", textContent: "Role" }));
    sortSel.value = store.get("tipSort", "priority");
    const paint = () => {
      const by = sortSel.value;
      const rows = vs.map(([oid, t]) => ({ oid, t, p: tipPriority(id, oid, t) }));
      rows.sort(by === "priority" ? (x, y) => y.p.score - x.p.score || E.hero[x.oid].name.localeCompare(E.hero[y.oid].name)
        : by === "role" ? (x, y) => ["tank", "damage", "support"].indexOf(E.hero[x.oid].role) - ["tank", "damage", "support"].indexOf(E.hero[y.oid].role) || E.hero[x.oid].name.localeCompare(E.hero[y.oid].name)
        : (x, y) => E.hero[x.oid].name.localeCompare(E.hero[y.oid].name));
      list.replaceChildren(...rows.map(({ oid, t, p }) => el("details", { className: "mtip" },
        el("summary", {}, portrait(oid), el("b", { textContent: `vs ${E.hero[oid].name}` }),
          el("span", { className: "prio-badge p" + p.level, title: p.why, textContent: PRIO_LABEL[p.level] }),
          t.rating ? el("span", { className: "hint", textContent: t.rating.toLowerCase() }) : null), tipBlock(t.text))));
    };
    sortSel.addEventListener("change", () => { store.set("tipSort", sortSel.value); sfx.click(); paint(); });
    paint();
    box.append(el("div", { className: "mtips-head" }, el("h3", { textContent: "Matchup tips" }), el("label", { className: "inline-sort" }, "Sort by", sortSel)),
      el("p", { className: "hint", textContent: "Priority puts the matchups that need the most attention first: who the wiki calls a priority target or a high-risk fight, then the biggest matchup swings in the stats." }), list);
    enhanceSelect(sortSel, { onOpen: () => sfx.click() });
  }
  if (g) box.append(el("p", { className: "credit" }, "Abilities and tips from the ", el("a", { href: g.source, target: "_blank", rel: "noopener", textContent: "Overwatch Wiki" }), " (CC BY-SA 3.0)."));
}

// ---------- best perks (rules of thumb from each perk's description, not stats; see perks.js) ----------
function perkCtx(c = {}) {
  const m = c.mapId ? E.map[c.mapId] : null;
  return { enemies: c.enemies || [], allies: c.allies || [], map: m, traits: m ? mapTraits[m.id] : null };
}
function perkBox(heroId, ctx, { title, sub, compact = false } = {}) {
  const r = rankPerks(E, perkData, heroId, ctx);
  if (!r) return null;
  const h = E.hero[heroId];
  const tier = (key, label) => {
    const [best, other] = r[key];
    return el("div", { className: "perk-tier" },
      el("div", { className: "perk-tier-head", textContent: label }),
      el("div", { className: "perk best" },
        el("div", { className: "perk-top" }, el("span", { className: "perk-badge", textContent: "Best" }), el("b", { textContent: best.perk.name })),
        el("p", { className: "perk-desc", textContent: best.perk.desc }),
        el("ul", { className: "perk-why" }, best.reasons.slice(0, compact ? 2 : 4).map((t) => el("li", {}, ...rich(t))), best.vs ? el("li", { className: "perk-vs" }, ...rich(best.vs)) : null)),
      other ? el("div", { className: "perk other" },
        el("div", { className: "perk-top" }, el("span", { className: "perk-badge alt", textContent: "Other" }), el("b", { textContent: other.perk.name })),
        el("p", { className: "perk-desc", textContent: other.perk.desc })) : null);
  };
  return el("div", { className: "perk-box" + (compact ? " compact" : "") },
    title ? el("div", { className: "perk-head" }, portrait(heroId), el("div", {}, el("b", { textContent: title }), sub ? el("small", { className: "hint", textContent: sub }) : null)) : null,
    el("div", { className: "perk-tiers" }, tier("minor", "Minor perk · level 2"), tier("major", "Major perk · level 3")),
    el("p", { className: "credit" }, `A rule of thumb from what each perk does, ${h.role === "support" ? "your team" : "the enemies"} and the map. There are no public perk win rates. Perks from the `,
      el("a", { href: r.source, target: "_blank", rel: "noopener", textContent: "Overwatch Wiki" }), " (CC BY-SA 3.0)."));
}

// How much a matchup tip deserves your attention, 1 (low) to 4 (top), from the wiki's priority-target and
// risk labels, with the stats' matchup size as a tiebreak.
const PRIO_LABEL = { 4: "Top priority", 3: "High", 2: "Medium", 1: "Low" };
const PRIO_WORDS = [["EXTREMELY HIGH", 5], ["VERY HIGH", 4.5], ["EXTREME", 5], ["HIGH", 4], ["MEDIUM", 3], ["VERY LOW", 1], ["LOW", 2]];
const wordScore = (txt) => { const last = (txt || "").toUpperCase().split("->").pop(); for (const [w, v] of PRIO_WORDS) if (last.includes(w)) return v; return null; };
function tipPriority(id, oid, t) {
  const target = /PRIORITY TARGET/i.test(t.rating || "") ? wordScore(t.rating) : null;
  const risk = wordScore(t.risk);
  const swing = Math.min(3, Math.abs(E.matchup(id, oid).rating) / 3); // 0..3
  const base = target ?? risk ?? 1 + swing;
  const score = base + swing / 10;
  const level = base >= 4.5 ? 4 : base >= 3.5 ? 3 : base >= 2.5 ? 2 : 1;
  return { score, level, why: [target != null ? `Wiki: ${t.rating.toLowerCase()}` : null, t.risk ? `Wiki: ${t.risk.toLowerCase()}` : null, `Stats: ${signed1(E.matchup(id, oid).rating)} for you`].filter(Boolean).join(" · ") };
}

// ---------- game plan (custom mode) ----------
var planHero = null;
async function renderPlan(ctx, role, ranked, mine) {
  const box = $("c-plan");
  const m = E.map[ctx.mapId];
  const options = (mine.length ? mine : ranked).slice(0, 5).map((r) => r.heroId);
  if (custom.current && E.hero[custom.current]?.role === role && !options.includes(custom.current)) options.unshift(custom.current);
  if (!options.includes(planHero)) planHero = custom.current && options.includes(custom.current) ? custom.current : options[0];
  const id = planHero;
  if (!id) { box.innerHTML = ""; return; }
  const token = (box.dataset.token = String(Math.random()));
  const h = E.hero[id];
  const o = OBJECTIVES[m.mode];
  const sc = E.scoreHero(id, ctx);
  const style = sc.factors.find((f) => f.key === "style");
  const parts = [];
  parts.push(el("div", { className: "plan-head" }, el("h3", {}, "Game ", el("span", { textContent: "plan" })),
    el("div", { className: "plan-pick" }, options.map((x) => {
      const b = el("button", { className: "plan-chip" + (x === id ? " on" : ""), title: E.hero[x].name }, portrait(x), E.hero[x].name);
      b.onclick = () => { planHero = x; sfx.click(); renderPlan(ctx, role, ranked, mine); };
      return b;
    }))));
  const goal = o ? (o.any || o[ctx.side] || o.attack) : "";
  parts.push(el("div", { className: "plan-sec" }, el("h4", { textContent: `The goal on ${m.name}` }), el("p", { textContent: goal })));
  const lean = h.style ? Object.entries(h.style).sort((a, b) => b[1] - a[1])[0][0] : null;
  parts.push(el("div", { className: "plan-sec" }, el("h4", { textContent: `Your job as ${h.name}` }),
    el("p", { textContent: `${ROLE_JOB[h.role]} ${lean ? STYLE_TIP[lean] : ""}` }),
    style ? el("p", { className: "hint", textContent: `${style.headline}.` }) : null));
  const enemyList = el("div", { className: "plan-list" });
  const allyList = el("div", { className: "plan-list" });
  if (ctx.enemies.length) parts.push(el("div", { className: "plan-sec" }, el("h4", { textContent: "Into their team" }), enemyList));
  if (ctx.allies.length) parts.push(el("div", { className: "plan-sec" }, el("h4", { textContent: "With your team" }), allyList));
  if (!ctx.enemies.length && !ctx.allies.length) parts.push(el("p", { className: "hint", textContent: "Add heroes to the teams above to get tips for each matchup." }));
  box.replaceChildren(...parts);
  // Fill matchup tips (wiki text when it exists, otherwise our own reasoning).
  const enemies = ctx.enemies.map((e) => ({ e, r: E.matchup(id, e).rating })).sort((a, b) => a.r - b.r);
  for (const { e, r } of enemies) {
    const tip = await wikiTip(id, e, "vs");
    if (box.dataset.token !== token) return;
    const verdict = r >= 1 ? "You win this matchup" : r <= -1 ? "They win this matchup" : "Even matchup";
    const why = r >= 1 ? E.matchupWhy(h, E.hero[e]) : r <= -1 ? E.matchupWhy(E.hero[e], h) : "";
    enemyList.append(el("div", { className: "plan-row " + (r >= 1 ? "good" : r <= -1 ? "bad" : "") }, portrait(e),
      el("div", { className: "pr-main" }, el("b", { textContent: `${E.hero[e].name} · ${verdict} (${r > 0 ? "+" : ""}${r})` }),
        why ? el("p", { className: "hint", textContent: why }) : null,
        tip?.other ? el("p", { className: "tip-from", textContent: `From ${E.hero[e].name}'s wiki page, so "you" means ${E.hero[e].name}:` }) : null,
        tip ? tipBlock(tip.text, "More from the wiki") : null)));
  }
  for (const a2 of ctx.allies) {
    const tip = await wikiTip(id, a2, "with");
    if (box.dataset.token !== token) return;
    const w = E.duo(id, a2);
    const reason = w !== null ? E.duoReason(h, E.hero[a2], w) : "";
    allyList.append(el("div", { className: "plan-row" + (w !== null && w >= 52 ? " good" : "") }, portrait(a2),
      el("div", { className: "pr-main" }, el("b", { textContent: E.hero[a2].name + (w !== null ? ` · ${w}% win rate together` : "") }),
        reason ? el("p", { className: "hint", textContent: reason }) : null,
        tip ? tipBlock(tip.text, "More from the wiki") : (!reason ? el("p", { className: "hint", textContent: "No special pairing either way. Play your normal game alongside them." }) : null))));
  }
  const g = await loadGuide(id);
  if (box.dataset.token === token && (ctx.enemies.length || ctx.allies.length))
    box.append(el("p", { className: "credit" }, "Written tips from the ", el("a", { href: g?.source || "https://overwatch.fandom.com", target: "_blank", rel: "noopener", textContent: "Overwatch Wiki" }), " (CC BY-SA 3.0) where available; the rest is our best guess from stats and play styles."));
}

// ---------- modal back button ----------
// Each open sheet adds a history entry, so the phone's back button or back swipe closes the sheet
// instead of leaving the site (or leaving you stuck on a sheet whose ✕ is out of reach).
const openSheets = [];
let skipPops = 0;
addEventListener("popstate", () => {
  if (skipPops) { skipPops--; return; }
  openSheets.at(-1)?.(true);
});
function trackSheet(closeNow) {
  history.pushState({ owpaSheet: true }, "");
  let done = false;
  const close = (fromBack = false) => {
    if (done) return;
    done = true;
    openSheets.splice(openSheets.indexOf(close), 1);
    closeNow();
    if (fromBack !== true && history.state?.owpaSheet) { skipPops++; history.back(); }
  };
  openSheets.push(close);
  return close;
}

// ---------- hero picker modal ----------
function openPicker(role, current, taken, onPick) {
  sfx.open();
  const close = trackSheet(() => { modal.classList.add("closing"); setTimeout(() => modal.remove(), 180); removeEventListener("keydown", onKey); });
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
  modal.onclick = (e) => { if (e.target === modal) close(); }; // an on-handler returning false would cancel clicks inside (checkboxes, forms)
  document.body.append(modal);
  dialogA11y(modal);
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
  $("c-obj").replaceChildren(objectiveGuide(m, ctx.side) || "");

  const role = $("c-role").value;
  const poolName = $("c-pool").value; // "" means "All heroes"
  const pool = poolName ? pools[poolName] : null;
  const ranked = E.rankHeroes(ctx, { role });
  const max = Math.max(1, ...ranked.map((r) => Math.abs(r.score)));
  const mine = pool ? ranked.filter((r) => pool.includes(r.heroId)) : ranked;
  const grades = Object.fromEntries(mine.map((r) => [r.heroId, E.gradePick(r.heroId, ctx, role).grade]));
  renderSwap(ctx, role, ranked, mine);
  renderDuo(ctx, role, mine);
  renderCustomPerks(ctx, role, ranked, mine);
  renderPlan(ctx, role, ranked, mine);
  $("c-hint").textContent = `${ctx.enemies.length} of 5 enemies set${ctx.side ? "" : ` · ${m.mode} has no attack or defense side`}. Click a hero to see why.`;
  $("c-results").innerHTML = "";
  if (!mine.length) $("c-results").append(el("p", { className: "hint", textContent: "No heroes of this role in the selected pool. Add some in My pools." }));
  mine.forEach((r, i) => $("c-results").append(resultCard(r, { open: i === 0, grade: grades[r.heroId], i, max, why: { ctx, role } })));
  $("c-best").innerHTML = "";
  ranked.slice(0, 3).forEach((r, i) => $("c-best").append(resultCard(r, { i, max, why: { ctx, role } })));
}
for (const [id, key] of [["c-map", "map"], ["c-side", "side"], ["c-role", "role"]])
  $(id).addEventListener("change", () => { custom[key] = $(id).value; saveCustom(); renderSlots(); renderCustom(); });
$("c-pool").addEventListener("change", () => {
  const v = $("c-pool").value;
  store.set("customAll", v === "");
  if (v) setActivePool(v);
  renderCustom();
});

// ---------- challenge + daily ----------
const DIFF = { easy: { choices: 4, mult: 1 }, normal: { choices: 8, mult: 1.5 }, hard: { choices: 99, mult: 2 } };
const POINTS = { S: 130, A: 100, B: 70, C: 40, D: 15, F: 0 };
const TIME_LIMIT = 15; // seconds in timed mode
const DAILY_ROUNDS = 5;
const DAILY_RANK = "All"; // the daily is always All ranks + Normal so everyone plays the same puzzle
// A "run" is the current Challenge session. Changing mode, role, pool or rank starts a new run.
// Endless, Timed and Ban phase have no difficulty: you choose from every hero in your active pool.
// Infinite draws from every hero with a difficulty, and the run ends at the first pick graded below B.
const POOL_DIFF = { choices: 99, mult: 1 };
const DNAME = { easy: "Easy", normal: "Normal", hard: "Hard" };
const SURVIVES = (g) => "SAB".includes(g);
const game = Object.assign({ score: 0, streak: 0, best: 0, rounds: 0, key: "" }, store.get("game", {}));
let roundHistory = store.get("history", []);
$("g-role").value = store.get("gRole", "damage");
$("g-mode").value = ["endless", "timed", "timedban", "bans", "infinite", "practice", "swap", "drill", "quiz", "match", "skins", "mapvote", "perkpick"].includes(store.get("gMode")) ? store.get("gMode") : "endless";
$("d-mode").value = ["picks", "bans", "timed", "timedban", "skins", "weekly"].includes(store.get("dMode")) ? store.get("dMode") : "picks";
$("g-diff").value = store.get("gDiff", "normal");
$("d-role").value = store.get("dRole", "damage"); $("d-diff").value = store.get("dDiff", "hard");
const usesDiff = (m) => m === "infinite" || m === "skins";
const runKey = () => { const m = $("g-mode").value; return [m, m === "skins" ? "" : $("g-role").value, usesDiff(m) ? $("g-diff").value : activePool, m === "skins" || m === "quiz" || m === "match" ? "" : $("rank").value, m === "match" ? matchState()?.seed ?? "" : m === "drill" ? drillHeroes()[$("g-role").value] ?? "" : ""].join("|"); };
// Difficulty labels depend on the mode: hero choices for picks, crop size for Skins.
const DIFF_LABELS = { picks: { easy: "Easy (4)", normal: "Normal (8)", hard: "Hard (all)" }, skins: { easy: "Easy (big crop)", normal: "Medium crop", hard: "Hard (tiny crop)" } };
const DAILY_DIFF_LABELS = { picks: { easy: "Easy (4 choices)", normal: "Normal (8 choices)", hard: "Hard (every hero)" }, skins: DIFF_LABELS.skins };
function labelDiff(sel, labels) { for (const o of sel.options) if (o.textContent !== labels[o.value]) o.textContent = labels[o.value]; }
const SKIN_DNAME = { easy: "Easy", normal: "Medium", hard: "Hard" };
const DAILY_MODE_NAME = { picks: "Picks", bans: "Ban phase", timed: "Timed pick", timedban: "Timed ban", skins: "Skins", weekly: "Weekly" };
function resetRun() {
  Object.assign(game, { score: 0, streak: 0, rounds: 0, key: runKey(), over: false, runBest: 0, saved: null, log: [], hintUsed: false });
  renderBoard();
}

// Seeded random so the daily challenge is the same for everyone.
function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// Each daily mode is its own puzzle. Ban phase and Skins don't depend on your role.
function dailyState() {
  const dm = $("d-mode").value;
  const key = dm === "weekly" ? `${weekKey()}|weekly|any|hard` : `${todayKey()}|${dm}|${isBanPlay(dm) || dm === "skins" ? "any" : $("d-role").value}|${$("d-diff").value}`;
  const all = store.get("dailies", {});
  const d = all[key] || { key, grades: [], points: 0 };
  return d;
}
function saveDaily(d) {
  if (!d.key.includes("|weekly|")) logDaily(d);
  const all = store.get("dailies", {});
  all[d.key] = d;
  // keep only today's dailies and this week's weekly
  for (const k of Object.keys(all)) if (!k.startsWith(todayKey()) && !k.startsWith(weekKey())) delete all[k];
  store.set("dailies", all);
}

function renderBoard(changed = []) {
  for (const k of ["score", "streak", "best", "rounds"]) {
    const n = $("g-" + k);
    if (changed.includes(k)) { countUp(n, game[k], { prefix: false, duration: 600 }); n.classList.remove("bump"); void n.offsetWidth; n.classList.add("bump"); }
    else { n.textContent = game[k]; n.dataset.value = game[k]; }
  }
  $("g-streak-box").classList.toggle("on-fire", game.streak >= 3);
  store.set("game", game);
}
// Skins rounds are right or wrong, not graded: they're stored as S/F but shown as ✓/✗.
const isSkinsKey = (key) => key?.split("|")[1] === "skins";
const gradeTile = (g, skins, props = {}) => skins && g
  ? el("div", { ...props, className: "grade mark " + (g === "S" ? "ok" : "no"), textContent: g === "S" ? "✓" : "✗", title: g === "S" ? "Correct" : "Wrong" })
  : el("div", { ...props, className: "grade " + (g || "empty"), textContent: g || "·" });
function renderDailyBoard(d) {
  $("d-round-no").textContent = `${Math.min(d.grades.length + 1, DAILY_ROUNDS)} / ${DAILY_ROUNDS}`;
  $("d-points").textContent = d.points;
  const g = $("d-grades");
  g.innerHTML = "";
  for (let i = 0; i < DAILY_ROUNDS; i++) g.append(gradeTile(d.grades[i], isSkinsKey(d.key)));
}
const MODE_NAME = { endless: "Endless", timed: "Timed pick", timedban: "Timed ban", bans: "Ban phase", infinite: "Infinite", daily: "Daily", mapvote: "Map vote", perkpick: "Perk pick", practice: "Practice", swap: "Swap round", drill: "Hero drill", quiz: "Counter quiz", match: "Friend match" };
const signed1 = (n) => (n > 0 ? "+" : n < 0 ? "−" : "±") + Math.abs(Math.round(n * 10) / 10);
// Everything needed to replay a round later: both teams, the top 3 with reasons, and why the best beat your pick.
function roundDetail(round, ranked, id) {
  const { ctx, role, bans } = round;
  const brief = (r) => ({ id: r.heroId, score: r.score, reasons: [...r.factors].filter((f) => Math.abs(f.points) >= 0.5).sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 3).map((f) => ({ k: f.key, p: f.points, h: f.headline ?? f.text })) });
  const mine = id ? ranked.find((r) => r.heroId === id) : null;
  return { role, rank: ctx.rank, allies: ctx.allies, enemies: bans ? [] : ctx.enemies, bans: !!bans,
    top: ranked.slice(0, 3).map(brief), mine: mine ? brief(mine) : null, diffs: id && id !== ranked[0].heroId ? factorDiffs(round, ranked[0], mine) : [] };
}
// "+6 Matchups vs Winston": how much more each factor gave the best pick than yours, and the hero behind it.
function factorDiffs(round, best, mine) {
  const pts = (r) => Object.fromEntries(r.factors.map((f) => [f.key, f.points]));
  const pb = pts(best), pm = pts(mine);
  const { ctx, bans } = round;
  const foes = bans ? ctx.allies : ctx.enemies, friends = bans ? [] : ctx.allies;
  const your = bans ? "your " : "";
  const out = [];
  for (const k of [...Object.keys(FACTOR_LABEL), "stay"]) {
    const d = Math.round(((pb[k] || 0) - (pm[k] || 0)) * 10) / 10;
    if (Math.abs(d) < 0.5) continue;
    let who = "";
    if (k === "counters" && foes.length) {
      const swing = foes.map((e) => ({ e, v: E.matchup(best.heroId, e).rating - E.matchup(mine.heroId, e).rating })).sort((a, b) => (d > 0 ? b.v - a.v : a.v - b.v))[0];
      if (swing && Math.abs(swing.v) >= 1) who = ` vs ${your}${E.hero[swing.e].name}`;
    } else if (k === "synergy" && friends.length) {
      const swing = friends.map((a) => ({ a, v: (E.duo(best.heroId, a) ?? 50) - (E.duo(mine.heroId, a) ?? 50) })).sort((x, y) => (d > 0 ? y.v - x.v : x.v - y.v))[0];
      if (swing && Math.abs(swing.v) >= 1) who = ` with ${E.hero[swing.a].name}`;
    } else if (k === "map") who = ` on ${E.map[ctx.mapId].name}`;
    else if (k === "rank") who = ctx.rank === "All" ? " across all ranks" : ` in ${ctx.rank}`;
    out.push({ k, d, text: `${signed1(d)} ${factorName(k)}${who}` });
  }
  return out.sort((a, b) => b.d - a.d);
}
function teamStrip(label, ids, cls, you = null) {
  return el("div", { className: "hd-team " + cls }, el("span", { className: "hd-label", textContent: label }),
    el("div", { className: "hd-minis" }, ids.map((id) => el("span", { className: "hd-mini", title: E.hero[id]?.name ?? id }, portrait(id))),
      you ? el("span", { className: "hd-mini you", title: "Your pick" }, you) : null));
}
const voteName = (k) => (k === "random" ? "Random" : E.map[k]?.name ?? k);
function historyDetail(h) {
  const body = el("div", { className: "hist-detail" });
  if (h.mode === "perkpick") {
    body.append(el("p", {}, `${E.hero[h.pick]?.name} on ${E.map[h.map]?.name ?? h.map}: you took `, el("b", { textContent: h.perks }),
      h.perks === h.perksBest ? ", the best pair here." : `. Best was ${h.perksBest}.`));
    if (h.allies) body.append(teamStrip("Your team", h.allies, "ally", portrait(h.pick)), teamStrip("Enemy team", h.enemies, "enemy"));
    return body;
  }
  if (h.mode === "quiz") {
    const r = E.matchup(h.pick, h.foe).rating, rb = E.matchup(h.best, h.foe).rating;
    body.append(el("p", {}, `Into ${E.hero[h.foe]?.name}: you picked `, el("b", { textContent: E.hero[h.pick]?.name }), ` (${signed1(r)})`,
      h.pick === h.best ? ", the best answer." : `. ${E.hero[h.best]?.name} was best (${signed1(rb)}).`));
    return body;
  }
  if (h.mode === "mapvote") {
    body.append(el("p", {}, `${E.hero[h.pick]?.name}: you voted `, el("b", { textContent: voteName(h.vote) }), h.vote === h.voteBest ? ", the best map for them." : `. ${voteName(h.voteBest)} was better for them.`));
    return body;
  }
  if (!h.top) { body.append(el("p", { className: "hint", textContent: "This round was played before details were saved." })); return body; }
  const mapLine = `${E.map[h.map]?.name ?? h.map} · ${E.map[h.map]?.mode ?? ""}${h.side ? " · " + (h.side === "attack" ? "Attacking" : "Defending") : ""} · ${h.rank === "All" ? "All ranks" : h.rank}`;
  body.append(el("div", { className: "hd-map", textContent: mapLine }));
  if (h.bans) body.append(teamStrip("Your team", h.allies, "ally"));
  else body.append(teamStrip("Your team", h.allies, "ally", h.pick ? portrait(h.pick) : el("div", { className: "portrait", textContent: "⏱" })), teamStrip("Enemy team", h.enemies, "enemy"));
  body.append(el("div", { className: "hd-you" }, el("div", { className: "grade " + h.grade, textContent: h.grade }),
    el("span", {}, h.pick ? el("b", { textContent: E.hero[h.pick]?.name }) : "Time ran out",
      h.mine ? ` scored ${h.mine.score > 0 ? "+" : ""}${h.mine.score}` : "", h.pick === h.best ? ", the top pick." : ".")));
  body.append(el("div", { className: "hd-top" }, h.top.map((t, i) => el("div", { className: "hd-top-row" + (t.id === h.pick ? " mine" : "") },
    el("span", { className: "hd-rank", textContent: "#" + (i + 1) }), heroLink(t.id),
    el("div", { className: "hd-top-main" }, el("b", {}, E.hero[t.id]?.name, el("span", { className: "hd-score " + (t.score >= 0 ? "pos" : "neg"), textContent: ` ${t.score > 0 ? "+" : ""}${t.score}` })),
      el("ul", {}, t.reasons.map((r) => el("li", { className: r.p > 0 ? "good" : "bad" }, el("b", { textContent: `${signed1(r.p)} ${factorName(r.k)}` }), " ", ...rich(r.h)))))))));
  if (h.diffs?.length) body.append(diffBlock(h));
  return body;
}
function diffBlock(h) {
  return el("div", { className: "hd-diffs" }, el("span", { className: "hd-label", textContent: `Why ${E.hero[h.best]?.name} beat ${E.hero[h.pick]?.name}` }),
    el("div", { className: "diff-chips" }, h.diffs.map((d) => el("span", { className: "diff-chip " + (d.d > 0 ? "good" : "bad"), textContent: d.text }))));
}
function renderHistory() {
  const box = $("g-history");
  box.innerHTML = "";
  if (!roundHistory.length) { box.append(el("p", { className: "hint", textContent: "Your last rounds will show up here." })); return; }
  roundHistory.slice(0, 20).forEach((h, i) => {
    const row = el("details", { className: "hist-item", style: `--i:${i}` },
      el("summary", { className: "hist-row" },
        el("div", { className: "grade " + h.grade, textContent: h.grade }),
        h.pick ? portrait(h.pick) : el("div", { className: "portrait", textContent: "⏱" }),
        el("div", { className: "hist-main" },
          el("b", { textContent: h.pick ? E.hero[h.pick]?.name : "Time ran out" }),
          el("span", { textContent: h.mode === "quiz" ? `Into ${E.hero[h.foe]?.name ?? "?"} · Counter quiz${h.pick !== h.best ? " · best was " + (E.hero[h.best]?.name ?? "") : ""}`
            : h.mode === "perkpick" ? `${h.perks} · Perk pick${h.perks !== h.perksBest ? " · best was " + h.perksBest : ""}`
            : h.mode === "mapvote" ? `Voted ${voteName(h.vote)} · Map vote${h.vote !== h.voteBest ? " · best was " + voteName(h.voteBest) : ""}`
            : `${E.map[h.map]?.name ?? h.map}${h.side ? " · " + h.side : ""} · ${MODE_NAME[h.mode] ?? h.mode}${h.pick !== h.best ? " · best was " + (E.hero[h.best]?.name ?? "") : ""}` })),
        el("div", { className: "hist-pts", textContent: "+" + h.pts })));
    let filled = false;
    row.addEventListener("toggle", () => { if (row.open && !filled) { filled = true; row.append(historyDetail(h)); } if (row.open) sfx.click(); });
    box.append(row);
  });
}
// Dev mode: for each pick in order, what it had over the next one down.
function devLadder(round, ranked) {
  const box = el("details", { className: "panel dev-ladder", open: true },
    el("summary", {}, el("span", { className: "dev-tag", textContent: "DEV" }), " Why each pick ranks above the next"));
  for (let i = 0; i < ranked.length - 1; i++) {
    const a = ranked[i], b = ranked[i + 1];
    const diffs = factorDiffs(round, a, b);
    box.append(el("div", { className: "dev-row" },
      el("div", { className: "dev-pair" }, el("b", { textContent: `#${i + 1} ${E.hero[a.heroId].name}` }), " over ", el("b", { textContent: `#${i + 2} ${E.hero[b.heroId].name}` }),
        el("span", { className: "dev-gap", textContent: ` by ${signed1(a.score - b.score)} (${a.score} vs ${b.score})` })),
      el("div", { className: "diff-chips" }, diffs.length ? diffs.map((d) => el("span", { className: "diff-chip " + (d.d > 0 ? "good" : "bad"), textContent: d.text }))
        : el("span", { className: "hint", textContent: "Every factor within 0.5; it's a near tie." }))));
  }
  return box;
}
// End-of-run review: every round where you missed the top pick, and what the best pick had over yours.
function runReview(log) {
  const misses = log.filter((h) => (h.mode === "quiz" ? h.pick !== h.best : h.mode === "mapvote" ? h.vote !== h.voteBest : h.mode === "perkpick" ? h.perks !== h.perksBest : h.pick !== h.best));
  const good = log.length - misses.length;
  const wrap = el("div", { className: "run-review" },
    el("h2", { className: "rep-h" }, "Run ", el("span", { textContent: "review" })),
    el("p", { className: "hint", textContent: !log.length ? "No rounds played in this run." : `${log.length} round${log.length === 1 ? "" : "s"} played. You found the top pick ${good} time${good === 1 ? "" : "s"}${misses.length ? `, and missed it ${misses.length} time${misses.length === 1 ? "" : "s"}:` : ". Flawless!"}` }));
  misses.forEach((h, i) => wrap.append(h.mode === "quiz" ? el("div", { className: "panel review-row", style: `--i:${i}` },
    el("div", { className: "rv-head" }, el("div", { className: "grade " + h.grade, textContent: h.grade }),
      el("div", { className: "rv-main" }, el("b", { textContent: `Counter quiz · into ${E.hero[h.foe]?.name}` }),
        el("span", {}, "You picked ", el("b", { textContent: E.hero[h.pick]?.name }), ", best was ", el("b", { textContent: E.hero[h.best]?.name }))),
      el("div", { className: "rv-portraits" }, portrait(h.pick), el("span", { textContent: "→" }), portrait(h.best))))
    : h.mode === "perkpick" ? el("div", { className: "panel review-row", style: `--i:${i}` },
    el("div", { className: "rv-head" }, el("div", { className: "grade " + h.grade, textContent: h.grade }),
      el("div", { className: "rv-main" }, el("b", { textContent: `Perk pick · ${E.hero[h.pick]?.name} on ${E.map[h.map]?.name ?? h.map}` }),
        el("span", {}, "You took ", el("b", { textContent: h.perks }), ", best was ", el("b", { textContent: h.perksBest })))))
    : h.mode === "mapvote" ? el("div", { className: "panel review-row", style: `--i:${i}` },
    el("div", { className: "rv-head" }, el("div", { className: "grade " + h.grade, textContent: h.grade }),
      el("div", { className: "rv-main" }, el("b", { textContent: `Map vote · ${E.hero[h.pick]?.name}` }),
        el("span", {}, "You voted ", el("b", { textContent: voteName(h.vote) }), ", best was ", el("b", { textContent: voteName(h.voteBest) })))))
    : el("div", { className: "panel review-row", style: `--i:${i}` },
    el("div", { className: "rv-head" }, el("div", { className: "grade " + h.grade, textContent: h.grade }),
      el("div", { className: "rv-main" },
        el("b", { textContent: `${E.map[h.map]?.name ?? h.map}${h.side ? " · " + (h.side === "attack" ? "Attacking" : "Defending") : ""}` }),
        el("span", {}, "You ", h.bans ? "banned " : "picked ", el("b", { textContent: h.pick ? E.hero[h.pick]?.name : "nothing (time ran out)" }), ", best was ", el("b", { textContent: E.hero[h.best]?.name ?? h.best }),
          h.mine && h.top ? ` (${h.top[0].score > 0 ? "+" : ""}${h.top[0].score} vs ${h.mine.score > 0 ? "+" : ""}${h.mine.score})` : "")),
      el("div", { className: "rv-portraits" }, h.pick ? portrait(h.pick) : null, el("span", { textContent: "→" }), portrait(h.best))),
    h.diffs?.length ? el("div", { className: "diff-chips" }, h.diffs.map((d) => el("span", { className: "diff-chip " + (d.d > 0 ? "good" : "bad"), textContent: d.text })))
      : el("p", { className: "hint", textContent: h.pick ? "Only small differences." : "No pick was made in time." }))));
  return wrap;
}

// Each game area keeps its own state (and timer) so the Challenge and Daily tabs never interfere.
const AREAS = { challenge: { root: "g-round", state: "idle", timer: null }, daily: { root: "d-round", state: "idle", timer: null } };
function stopTimer(kind) { const a = AREAS[kind]; if (a.timer) { cancelAnimationFrame(a.timer.raf); a.timer.anim?.pause(); a.timer = null; } }
const isActive = (tab) => $("tab-" + tab).classList.contains("active");

// Ban phase scores a hero as if they were on the enemy side, so reword "enemy" lines to be about your team.
function banView(r) {
  const fix = (t) => t.replace(/\*\*Strong into (.+?)\*\*/g, "**Beats your $1**").replace(/\*\*Weak into (.+?)\*\*/g, "**Loses to your $1**")
    .replace(" Play around them or let a teammate handle them.", "").replace(/^Even against /, "Even against your ")
    .replace(/the enemy team/g, "your team").replace(/^Counters your team$/, "Counters your team");
  return { ...r, factors: r.factors.map((f) => ({ ...f, headline: fix(f.headline), details: f.details.map(fix), text: fix(f.text) })) };
}
// Shows which pool the Challenge draws from (Ban phase uses every hero instead).
function paintPoolNote(mode = $("g-mode").value) {
  const note = $("g-poolnote");
  note.innerHTML = "";
  if (isBanPlay(mode)) { note.append(`Bans can be any hero not on your team.${mode === "timedban" ? " 15 seconds per ban." : ""}`); return; }
  if (mode === "skins") { note.append("Guess the hero from a cropped skin. Harder difficulties show a smaller piece."); return; }
  if (mode === "quiz") { note.append("One enemy hero, four heroes of your role: who wins that matchup most?"); return; }
  if (mode === "match") { const m = matchState(); note.append(m?.from ? `${m.from.name}'s match: 5 rounds, every ${ROLE_LABEL[m.role].toLowerCase()} hero, Normal. Beat ${m.from.points} points.` : "5 rounds, every hero of your role, Normal. Finish them, then send the link to a friend."); return; }
  if (mode === "infinite") {
    const b = infiniteBest()[`${$("g-diff").value}|${$("g-role").value}`];
    note.append("Every hero, 4/8/all choices by difficulty. The run ends at your first pick below ", el("b", { textContent: "B" }), ".",
      b ? el("span", { className: "best-note", textContent: ` Your best here: ${b.rounds} round${b.rounds === 1 ? "" : "s"}, ${b.score} pts.` }) : "");
    return;
  }
  const link = el("button", { className: "linkish", textContent: "Edit pools" });
  link.onclick = () => document.querySelector('nav [data-tab="pools"]').click();
  if (mode === "mapvote") { note.append("Lock in a hero from your pool, then vote for the map where they win the most. ", link); return; }
  if (mode === "drill") {
    const cur = drillHeroes()[$("g-role").value];
    const change = el("button", { className: "linkish", textContent: cur ? `Change hero (${E.hero[cur].name})` : "Choose your hero" });
    change.onclick = () => { sfx.click(); store.set("drillHero", { ...drillHeroes(), [$("g-role").value]: null }); resetRun(); newRound("challenge"); };
    note.append("Stay on your main, or swap to a better hero from your pool. ", change, " · ", link); return;
  }
  if (mode === "perkpick") { note.append("You get a hero from your pool, a map and both teams. Pick the minor and major perk that fit best. ", link); return; }
  const n = byRole($("g-role").value).filter((h) => (pools[activePool] || []).includes(h.id)).length;
  note.append(`Every round offers all ${n} ${ROLE_LABEL[$("g-role").value].toLowerCase()} heroes in this pool. `, link);
}
// Modes whose hero choices come from your active pool.
const POOL_MODES = new Set(["endless", "timed", "mapvote", "perkpick", "swap", "drill"]);
const isBanPlay = (play) => play === "bans" || play === "timedban";
const isTimedPlay = (play) => play === "timed" || play === "timedban";
const usePoolFor = (mode, daily) => !daily && POOL_MODES.has(mode);
const infiniteBest = () => store.get("infiniteBest", {});
// Saves the run if it beats the best for this difficulty + role (more rounds wins, then more points).
function saveInfiniteBest(diffKey, role, run) {
  const all = infiniteBest(), k = `${diffKey}|${role}`, prev = all[k] || null;
  const better = !prev || run.rounds > prev.rounds || (run.rounds === prev.rounds && run.score > prev.score);
  if (better) { all[k] = { ...run, t: Date.now() }; store.set("infiniteBest", all); }
  return { prev, better };
}
function renderRunOver() {
  const root = $("g-round");
  AREAS.challenge.state = "over";
  const diffKey = $("g-diff").value, role = $("g-role").value;
  const survived = Math.max(0, game.rounds - 1);
  const run = { rounds: survived, score: game.score, streak: game.runBest || 0 };
  const { prev, better } = game.saved || (game.saved = saveInfiniteBest(diffKey, role, run));
  store.set("game", game);
  root.innerHTML = "";
  const again = el("button", { className: "primary", textContent: "Play again" });
  again.onclick = () => { sfx.click(); resetRun(); newRound("challenge"); };
  root.append(el("div", { className: "panel run-over" },
    el("h2", {}, "Run ", el("span", { textContent: "over" })),
    el("p", { className: "hint", textContent: `Infinite · ${DNAME[diffKey]} · ${ROLE_LABEL[role]}` }),
    el("div", { className: "run-stats" }, stat(String(survived), survived === 1 ? "round survived" : "rounds survived"), stat(String(game.score), "points"), stat(String(run.streak), "best streak")),
    el("p", { className: "run-best" + (better && survived ? " new" : "") }, !survived && !prev ? "Out on the first round. Shake it off and go again!" : better
      ? (prev ? `New best! Your old best was ${prev.rounds} rounds and ${prev.score} points.` : "New best! This is your first Infinite run here.")
      : `Your best on ${DNAME[diffKey]} ${ROLE_LABEL[role].toLowerCase()} is ${prev.rounds} rounds and ${prev.score} points.`),
    el("div", { className: "next-wrap" }, again, el("div", { className: "kbd-hint", textContent: "or press Space" }))),
    runReview(game.log || []));
  paintPoolNote();
  checkAchievements();
  if (better && survived >= 3) setTimeout(() => confetti(innerWidth / 2, innerHeight / 3, 180), 250);
}
function emptyPoolMessage(root, role, n, need = 2) {
  AREAS.challenge.state = "idle";
  const go = el("button", { className: "primary", textContent: "Open My pools" });
  go.onclick = () => { sfx.click(); document.querySelector('nav [data-tab="pools"]').click(); };
  const r = ROLE_LABEL[role].toLowerCase();
  root.append(el("div", { className: "panel empty-report" },
    el("h3", { textContent: n ? `Only one ${r} hero in "${activePool}"` : `No ${r} heroes in "${activePool}"` }),
    el("p", { className: "hint", textContent: `Challenge rounds use the heroes in your active pool. Add at least ${need === 1 ? "one" : "two"} ${r} hero${need === 1 ? "" : "es"} to it, pick another pool, or pick another role above.` }),
    el("div", { className: "row" }, go)));
}
// Draws one pick or ban round from a random source. Daily rounds pass a seeded source, so this is the
// same for everyone (and the dev page can replay any day). Uses no page state.
function drawPickRound({ rand, role, play, diff, rank, poolIds = [], usePool = false }) {
  const rpick = (arr) => arr[Math.floor(rand() * arr.length)];
  const rshuffle = (arr) => arr.map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

  const m = rpick(data.maps);
  const side = SIDED.has(m.mode) ? rpick(["attack", "defense"]) : null;
  // Each team has unique heroes, but the enemy team may mirror yours (as in the real game).
  // Teammates avoid heroes from your pool when possible (not in daily, so it's the same for everyone).
  const drawTeam = (avoid = new Set()) => {
    const used = new Set();
    return (r) => {
      const free = byRole(r).filter((x) => !used.has(x.id));
      const preferred = free.filter((x) => !avoid.has(x.id));
      const h = rpick(preferred.length ? preferred : free);
      used.add(h.id);
      return h.id;
    };
  };
  const bans = isBanPlay(play);
  const youIndex = bans ? -1 : ROLE_SLOTS.indexOf(role);
  const drawAlly = drawTeam(usePool ? new Set(poolIds) : new Set());
  const allies = ROLE_SLOTS.map((r, i) => (i === youIndex ? null : drawAlly(r)));
  const drawEnemy = drawTeam();
  const enemies = ROLE_SLOTS.map((r) => drawEnemy(r));
  const ctx = { rank, mapId: m.id, side, allies: allies.filter(Boolean), enemies };
  const teammates = new Set(ctx.allies);
  let options = byRole(role).filter((h) => !teammates.has(h.id) && (!usePool || poolIds.includes(h.id))).map((h) => h.id);
  if (options.length < 2) options = byRole(role).filter((h) => !teammates.has(h.id)).map((h) => h.id); // safety net, teammates avoid your pool
  // Ban phase: candidates are every hero not on your team, scored by how strong they'd be against your team.
  const banCtx = bans ? { rank: ctx.rank, mapId: m.id, side: side ? (side === "attack" ? "defense" : "attack") : null, allies: [], enemies: allies } : null;
  if (bans) options = heroes.filter((h) => !allies.includes(h.id)).map((h) => h.id);
  const rankChoices = (ids) => bans
    ? ids.map((x) => banView(E.scoreHero(x, banCtx))).sort((p, q) => q.score - p.score)
    : E.rankHeroes(ctx, { role }).filter((r) => ids.includes(r.heroId));
  const ranked = rankChoices(options);
  let choices = rshuffle(options).slice(0, diff.choices);
  if (!choices.includes(ranked[0].heroId)) choices[0] = ranked[0].heroId; // the best answer is always offered
  // Choices are listed A to Z so a hero is easy to find. Ban phase also groups them by role (tank, damage, support).
  const ROLE_ORDER = { tank: 0, damage: 1, support: 2 };
  const byName = (a, b) => E.hero[a].name.localeCompare(E.hero[b].name);
  choices = choices.sort(bans ? (a, b) => ROLE_ORDER[E.hero[a].role] - ROLE_ORDER[E.hero[b].role] || byName(a, b) : byName);
  return { m, side, allies, enemies, ctx, banCtx, bans, options, ranked, choices, rankChoices };
}
// ---------- Daily streak ----------
// dailyLog keeps every daily you've played, by date: { "2026-12-20": { "picks|damage|hard": { g: "SABCA", p: 520 } } }.
// A day counts toward the streak once you finish any daily that day. Today not finished yet doesn't break it.
function logDaily(d) {
  const [date, ...rest] = d.key.split("|");
  const log = store.get("dailyLog", {});
  (log[date] ||= {})[rest.join("|")] = { g: d.grades.join(""), p: d.points };
  store.set("dailyLog", log);
  renderStreak();
}
const dayDone = (day) => Object.values(day || {}).some((x) => x.g.length >= DAILY_ROUNDS);
function streakInfo(log) {
  const d = new Date();
  if (!dayDone(log[dayKey(d)])) d.setDate(d.getDate() - 1);
  let cur = 0;
  while (dayDone(log[dayKey(d)])) { cur++; d.setDate(d.getDate() - 1); }
  // Best streak over every logged day.
  const days = Object.keys(log).filter((k) => dayDone(log[k])).sort();
  let best = 0, run = 0, prev = null;
  for (const k of days) {
    const t = new Date(k + "T12:00:00");
    run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  }
  return { cur, best: Math.max(best, cur), played: days.length };
}
function bestDayGrade(day) {
  let best = null;
  for (const x of Object.values(day || {})) for (const g of x.g) if (best == null || GRADE_VAL[g] > GRADE_VAL[best]) best = g;
  return best;
}
function renderStreak() {
  const box = $("d-streak");
  if (!box) return;
  const log = store.get("dailyLog", {});
  const { cur, best, played } = streakInfo(log);
  $("d-streak-sum").textContent = cur ? `Daily streak · 🔥 ${cur} day${cur === 1 ? "" : "s"}` : "Daily streak";
  const todayDone = dayDone(log[todayKey()]);
  const cells = [];
  for (let i = 0; i < 35; i++) {
    const d = new Date(); d.setDate(d.getDate() - 34 + i);
    const k = dayKey(d), day = log[k], g = bestDayGrade(day), done = dayDone(day);
    cells.push(el("div", { className: "cal-day" + (done ? " done" : day ? " partial" : "") + (k === todayKey() ? " today" : ""), title: `${d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}${day ? ": " + Object.entries(day).map(([m, x]) => `${DAILY_MODE_NAME[m.split("|")[0]] ?? m} ${x.g.split("").join(" ")} (${x.p} pts)`).join(", ") : ": not played"}` },
      el("span", { className: "cal-date", textContent: d.getDate() }), g && done ? el("i", { className: "grade " + g, textContent: g }) : null));
  }
  box.replaceChildren(
    el("div", { className: "streak-stats" },
      el("div", {}, el("b", { textContent: cur }), el("span", { textContent: "day streak" })),
      el("div", {}, el("b", { textContent: best }), el("span", { textContent: "best streak" })),
      el("div", {}, el("b", { textContent: played }), el("span", { textContent: "days played" }))),
    el("p", { className: "hint", textContent: todayDone ? "Today's done. Come back tomorrow to keep the streak going." : cur ? `Finish any daily today to make it ${cur + 1} days.` : "Finish any daily (all 5 rounds) to start a streak." }),
    el("div", { className: "cal" }, cells),
    el("p", { className: "hint cal-key", textContent: "Last 5 weeks. Each day shows your best grade. Hover or long-press a day for its scores." }));
}

// ---------- Weak spots ----------
// Every pick and ban round (any mode, Daily included, Practice left out) adds a small record. The
// Weak spots panel averages your grades by map type, side, role and the enemy's comp style.
const PICK_LOG_MAX = 500;
const GRADE_VAL = { S: 5, A: 4, B: 3, C: 2, D: 1, F: 0 };
const VAL_GRADE = (v) => "FDCBAS"[Math.max(0, Math.min(5, Math.round(v)))];
function enemyStyle(ids) {
  const n = {};
  for (const id of ids) { const p = styleProfile(E.hero[id]); if (p) n[p.main] = (n[p.main] || 0) + 1; }
  const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 2 ? top[0] : null;
}
function logPick(round, grade) {
  const { ctx, role, bans, swap } = round;
  const log = store.get("pickLog", []);
  log.push({ t: Date.now(), mode: round.mode, role: bans ? null : role, mm: E.map[ctx.mapId]?.mode, side: ctx.side, style: bans ? null : enemyStyle(ctx.enemies), bans: !!bans, swap: !!swap, g: grade });
  store.set("pickLog", log.slice(-PICK_LOG_MAX));
  renderWeakSpots();
}
function weakGroups(log) {
  const groups = new Map();
  const add = (key, label, r) => { const g = groups.get(key) || { key, label, n: 0, sum: 0 }; g.n++; g.sum += GRADE_VAL[r.g] ?? 0; groups.set(key, g); };
  for (const r of log) {
    if (r.bans) add("bans", "Ban rounds", r);
    else {
      if (r.role) add("role:" + r.role, `Picking ${ROLE_LABEL[r.role].toLowerCase()}`, r);
      if (r.style) add("style:" + r.style, `Against ${STYLE_DETAIL[r.style].label.toLowerCase()} comps`, r);
      if (r.swap) add("swap", "Swap decisions", r);
    }
    if (r.mm) add("mm:" + r.mm + (r.side || ""), `${r.mm}${r.side ? (r.side === "attack" ? ", attacking" : ", defending") : ""}`, r);
  }
  return [...groups.values()].map((g) => ({ ...g, avg: g.sum / g.n }));
}
function renderWeakSpots() {
  const box = $("g-weak");
  if (!box) return;
  const log = store.get("pickLog", []);
  const groups = weakGroups(log).filter((g) => g.n >= 3);
  const queued = practiceQueue().length;
  box.replaceChildren();
  if (groups.length < 2) {
    box.append(el("p", { className: "hint", textContent: `Play a few more pick or ban rounds and your weak and strong spots show up here (${log.length} round${log.length === 1 ? "" : "s"} so far; each group needs 3).` }));
  } else {
    const overall = log.reduce((a, r) => a + (GRADE_VAL[r.g] ?? 0), 0) / log.length;
    const sorted = [...groups].sort((a, b) => a.avg - b.avg || b.n - a.n);
    const row = (g) => el("div", { className: "ws-row" }, el("div", { className: "grade " + VAL_GRADE(g.avg), textContent: VAL_GRADE(g.avg) }),
      el("div", { className: "ws-main" }, el("b", { textContent: g.label }), el("span", { className: "hint", textContent: `${g.n} rounds · average ${(g.avg).toFixed(1)} of 5` })),
      el("div", { className: "ws-bar" }, el("i", { style: `width:${(g.avg / 5) * 100}%` })));
    box.append(el("p", { className: "hint", textContent: `Your average over ${log.length} rounds is ${VAL_GRADE(overall)} (${overall.toFixed(1)} of 5).` }),
      el("h4", { className: "ws-h", textContent: "Weakest" }), ...sorted.slice(0, 3).map(row),
      el("h4", { className: "ws-h", textContent: "Strongest" }), ...sorted.slice(-2).reverse().filter((g) => !sorted.slice(0, 3).includes(g)).map(row));
  }
  const go = el("button", { className: "primary", textContent: queued ? `Practice my misses (${queued})` : "No misses to practice yet", disabled: !queued });
  go.onclick = () => { sfx.click(); $("g-mode").value = "practice"; $("g-mode").dispatchEvent(new Event("change")); scrollTo({ top: 0, behavior: "smooth" }); };
  box.append(el("div", { className: "row ws-go" }, go));
}

// ---------- Practice my misses ----------
// Pick and ban rounds you graded B or lower (in any mode, Daily included) are saved here and come back,
// exactly as they were, in the "Practice my misses" mode until you get an A or S on them.
const PRACTICE_MAX = 60;
const practiceQueue = () => store.get("practice", []);
const scenarioKey = (ctx, role, bans) => [ctx.mapId, ctx.side, ctx.allies.join(","), bans ? "ban" : ctx.enemies.join(","), bans ? "" : role].join("|");
function addPractice(round, grade) {
  const { ctx, role, bans, choices } = round;
  const key = scenarioKey(ctx, role, bans);
  const q = practiceQueue().filter((x) => x.key !== key);
  q.push({ key, ctx: { rank: ctx.rank, mapId: ctx.mapId, side: ctx.side, allies: ctx.allies, enemies: bans ? [] : ctx.enemies }, role, bans: !!bans, choices, grade, tries: 0, t: Date.now() });
  store.set("practice", q.slice(-PRACTICE_MAX));
}
function updatePractice(item, grade) {
  const q = practiceQueue().filter((x) => x.key !== item.key);
  if (grade !== "S" && grade !== "A") q.push({ ...item, grade, tries: (item.tries || 0) + 1, t: Date.now() }); // still missed: back of the line
  store.set("practice", q);
}
// Oldest first, but never the round you just played if there's another one.
function nextPractice() {
  const q = practiceQueue().filter((x) => E.map[x.ctx.mapId] && [...x.ctx.allies, ...x.ctx.enemies].every((id) => E.hero[id]));
  if (!q.length) return null;
  return q[0].key === game.lastPractice && q.length > 1 ? q[1] : q[0];
}
function emptyPracticeMessage(root) {
  AREAS.challenge.state = "idle";
  const go = el("button", { className: "primary", textContent: "Play Endless" });
  go.onclick = () => { sfx.click(); $("g-mode").value = "endless"; $("g-mode").dispatchEvent(new Event("change")); };
  root.append(el("div", { className: "panel empty-report" },
    el("h3", { textContent: "Nothing to practice right now" }),
    el("p", { className: "hint", textContent: "Pick and ban rounds you grade B or lower, in any mode (Daily too), are saved here. They come back exactly as they were until you get an A or S on them." }),
    el("div", { className: "row" }, go)));
}
const ROLE_ORDER_N = { tank: 0, damage: 1, support: 2 };
const byNameId = (a, b) => E.hero[a].name.localeCompare(E.hero[b].name);
function drawPracticeRound(item) {
  const m = E.map[item.ctx.mapId];
  const ctx = { ...item.ctx };
  const bans = item.bans;
  const banCtx = bans ? { rank: ctx.rank, mapId: ctx.mapId, side: ctx.side ? (ctx.side === "attack" ? "defense" : "attack") : null, allies: [], enemies: ctx.allies } : null;
  const options = (item.choices || []).filter((id) => E.hero[id] && !ctx.allies.includes(id));
  const rankChoices = (ids) => bans
    ? ids.map((x) => banView(E.scoreHero(x, banCtx))).sort((p, q) => q.score - p.score)
    : E.rankHeroes(ctx, { role: item.role }).filter((r) => ids.includes(r.heroId));
  const ranked = rankChoices(options);
  const choices = [...options].sort(bans ? (a, b) => ROLE_ORDER_N[E.hero[a].role] - ROLE_ORDER_N[E.hero[b].role] || byNameId(a, b) : byNameId);
  // Your team in slot order, with the empty "You" slot back where you were.
  const allySlots = [...ctx.allies];
  if (!bans) allySlots.splice(ROLE_SLOTS.indexOf(item.role), 0, null);
  return { m, side: ctx.side, allies: allySlots, enemies: ctx.enemies, ctx, banCtx, bans, options, ranked, choices, rankChoices };
}

// ---------- Swap rounds ----------
// You're on the best pick from your pool, then the enemy swaps a hero to counter you. Stay or swap?
// Staying keeps your ultimate charge, so it gets the same head start the Swap advisor uses (3 points).
const STAY_BONUS = 3;
function drawSwapRound({ rand, role, rank, poolIds, usePool }) {
  const base = drawPickRound({ rand, role, play: "endless", diff: POOL_DIFF, rank, poolIds, usePool });
  // You're on one of the 2 best picks for the comp before the swap.
  const top = base.ranked.slice(0, 2);
  const cur = top[Math.floor(rand() * top.length)].heroId;
  // The enemy brings in a hero who is strong against you, picked at random from the 2 strongest.
  const slots = base.enemies.map((id, i) => i);
  const i = slots[Math.floor(rand() * slots.length)];
  const out = base.enemies[i], outRole = E.hero[out].role;
  const pool = heroes.filter((h) => h.role === outRole && !base.enemies.includes(h.id))
    .map((h) => ({ id: h.id, r: E.matchup(cur, h.id).rating })).sort((a, b) => a.r - b.r).slice(0, 2);
  const inId = pool[Math.floor(rand() * pool.length)].id;
  const enemies = base.enemies.map((id, j) => (j === i ? inId : id));
  const ctx = { ...base.ctx, enemies };
  const rankChoices = (ids) => E.rankHeroes(ctx, { role }).filter((r) => ids.includes(r.heroId)).map((r) => r.heroId !== cur ? r
    : { ...r, score: Math.round((r.score + STAY_BONUS) * 10) / 10, factors: [...r.factors, { key: "stay", points: STAY_BONUS, tone: "good", headline: "Staying keeps your ultimate charge", text: "Staying keeps your ultimate charge and your spot in the fight. A swap starts both from zero." }] })
    .sort((a, b) => b.score - a.score);
  const options = base.options;
  return { ...base, enemies, ctx, options, ranked: rankChoices(options), choices: [...options].sort(byNameId), rankChoices, swap: { cur, out, in: inId } };
}

// ---------- Hero drills ----------
// Pick a hero you main. Each round you're on them in a new match: stay, or swap to a better pick from your pool.
// Staying gets the same head start as in Swap rounds, so swap only when another hero is clearly better.
const drillHeroes = () => store.get("drillHero", {});
function drawDrillRound({ rand, role, rank, poolIds, usePool, cur }) {
  let base;
  for (let i = 0; i < 6; i++) { base = drawPickRound({ rand, role, play: "endless", diff: POOL_DIFF, rank, poolIds, usePool }); if (!base.ctx.allies.includes(cur)) break; }
  const options = [...new Set([cur, ...base.options])].filter((id) => !base.ctx.allies.includes(id) || id === cur);
  const rankChoices = (ids) => E.rankHeroes(base.ctx, { role }).filter((r) => ids.includes(r.heroId)).map((r) => r.heroId !== cur ? r
    : { ...r, score: Math.round((r.score + STAY_BONUS) * 10) / 10, factors: [...r.factors, { key: "stay", points: STAY_BONUS, tone: "good", headline: "Staying keeps your ultimate charge", text: "Staying keeps your ultimate charge and your spot in the fight. A swap starts both from zero." }] })
    .sort((a, b) => b.score - a.score);
  return { ...base, options, ranked: rankChoices(options), choices: [...options].sort(byNameId), rankChoices, drill: { cur } };
}
function drillHeroPicker(root, role, onPick) {
  AREAS.challenge.state = "idle";
  root.append(el("div", { className: "pick-title" }, "Who do ", el("span", { textContent: "you main?" }),
    el("small", { textContent: `Each round puts you on this ${ROLE_LABEL[role].toLowerCase()} in a new match. Decide whether to stay on them or swap to a better hero from "${activePool}".` })));
  const grid = el("div", { className: "choices" });
  byRole(role).forEach((h, i) => {
    const b = el("button", { className: "choice", style: `--i:${Math.min(i, 12)}` }, portrait(h.id), h.name);
    b.onclick = () => { sfx.select(); onPick(h.id); };
    grid.append(b);
  });
  root.append(grid);
  skipHiddenEntrances(grid.querySelectorAll(".choice"));
}

// ---------- Counter quiz ----------
// One enemy hero, four heroes of your role. Who does best into them? Scored on the matchup rating alone.
function newQuizRound(kind, { quiet = false, role }) {
  const area = AREAS[kind], root = $(area.root);
  root.innerHTML = "";
  delete root.dataset.map;
  // An enemy that at least one hero of your role clearly beats, so there is a right answer to find.
  let foe, ranked;
  for (let tries = 0; tries < 40; tries++) {
    foe = pick(heroes).id;
    const all = byRole(role).filter((h) => h.id !== foe).map((h) => ({ heroId: h.id, score: E.matchup(h.id, foe).rating })).sort((a, b) => b.score - a.score);
    const best = all[0];
    if (best.score < 2) continue;
    const rest = shuffle(all.slice(1).filter((r) => r.score <= best.score - 1.5)).slice(0, 3);
    if (rest.length < 3) continue;
    ranked = [best, ...rest].sort((a, b) => b.score - a.score);
    break;
  }
  const choices = ranked.map((r) => r.heroId).sort(byNameId);
  const round = { kind, role, foe, ranked, choices, mode: "quiz" };
  const f = E.hero[foe];
  root.append(el("div", { className: "panel vote-head quiz-head" }, portrait(foe),
    el("div", { className: "vote-head-text" }, el("div", { className: "big", textContent: f.name }), el("span", { className: "hint", textContent: `is on the enemy team (${ROLE_LABEL[f.role].toLowerCase()}).` }))));
  root.append(el("div", { className: "pick-title" }, "Who's best ", el("span", { textContent: `into ${f.name}?` }),
    el("small", { textContent: `Four ${ROLE_LABEL[role].toLowerCase()} heroes. Pick the one who wins this matchup most often. Only the matchup counts here: no map, no team.` })));
  const grid = el("div", { className: "choices quiz-choices" });
  choices.forEach((id, i) => {
    const b = el("button", { className: "choice", style: `--i:${i}` }, portrait(id), E.hero[id].name);
    b.dataset.id = id; b.dataset.key = i + 1;
    b.onclick = () => answerQuiz(id, round, grid);
    grid.append(b);
  });
  root.append(grid, el("div", { className: "quiz-result" }));
  area.state = "picking";
  if (!quiet) sfx.open();
}
function answerQuiz(id, round, grid) {
  const area = AREAS[round.kind];
  if (area.state !== "picking") return;
  area.state = "revealed";
  const { ranked, foe } = round;
  grid.classList.add("locked");
  grid.querySelectorAll("button").forEach((b) => { b.disabled = true; b.blur(); });
  const best = ranked[0], grade = E.gradeRanked(ranked, id), pts = POINTS[grade];
  const prevStreak = game.streak, prevBest = game.best;
  game.rounds++; game.score += pts;
  game.streak = SURVIVES(grade) ? game.streak + 1 : 0;
  game.best = Math.max(game.best, game.streak);
  game.runBest = Math.max(game.runBest || 0, game.streak);
  const picked = grid.querySelector(`[data-id="${id}"]`);
  picked.classList.add("picked");
  grid.querySelector(`[data-id="${best.heroId}"]`).classList.add("best");
  const entry = { t: Date.now(), map: null, side: null, mode: "quiz", pick: id, best: best.heroId, foe, grade, pts };
  roundHistory.unshift(entry); roundHistory = roundHistory.slice(0, 25); store.set("history", roundHistory);
  game.log = [...(game.log || []), entry].slice(-60);
  onGraded({ mode: "quiz", grade, role: round.role });
  const f = E.hero[foe];
  const head = `${E.hero[id].name}: #${ranked.findIndex((r) => r.heroId === id) + 1} of 4 · +${pts} points`;
  const sub = id === best.heroId ? `That's the best answer to ${f.name}. Nice read!` : `${E.hero[best.heroId].name} was best (${signed1(best.score)} vs your ${signed1(ranked.find((r) => r.heroId === id).score)}).`;
  const next = el("button", { className: "primary next-btn", textContent: "Next question" });
  next.onclick = () => goNext(round.kind);
  const verdict = el("div", { className: "panel verdict" + (grade === "S" ? "" : " shake") }, el("div", { className: "grade " + grade, textContent: grade }),
    el("div", {}, el("div", { className: "title", textContent: head }), el("div", { className: "hint", textContent: sub })),
    el("div", { className: "next-wrap" }, next, el("div", { className: "kbd-hint", textContent: "or press Space" })));
  const rows = ranked.map((r, i) => {
    const h = E.hero[r.heroId], m = E.matchup(r.heroId, foe);
    const why = m.rating >= 1 ? E.matchupWhy(h, f) : m.rating <= -1 ? E.matchupWhy(f, h) : "";
    const line = m.rating >= 1 ? `**${h.name}** is favored into ${f.name}.` : m.rating <= -1 ? `**${f.name}** is favored into ${h.name}.` : `About even.`;
    return el("div", { className: "panel quiz-row" + (r.heroId === id ? " mine" : "") + (i === 0 ? " top" : "") },
      el("span", { className: "hd-rank", textContent: "#" + (i + 1) }), portrait(r.heroId),
      el("div", { className: "quiz-main" }, el("b", { textContent: h.name }), el("p", {}, ...rich(line + (why ? " " + why : "")),
        m.disputed ? el("span", { className: "hint", textContent: " Stats and the wiki disagree on this one, so it's averaged." }) : null)),
      el("span", { className: "vote-delta " + (r.score >= 0 ? "up" : "down"), textContent: signed1(r.score) }));
  });
  const explain = el("div", { className: "quiz-explain" }, el("p", { className: "hint", textContent: "Each number is the matchup rating: how much more often that hero wins the fight against " + f.name + " (from stats, and the Overwatch Wiki where they agree)." }), ...rows);
  $(area.root).querySelector(".quiz-result").replaceChildren(verdict, explain);
  announceVerdict(verdict);
  renderHistory();
  sfx.grade(grade);
  renderBoard(["score", "rounds", "streak", "best"].filter((k) => k !== "best" || game.best !== prevBest));
  if (pts) floatText(picked, `+${pts}`);
  if (grade === "S") { const r = verdict.getBoundingClientRect(); confetti(r.left + 60, r.top + 40, 160); }
  if (game.streak >= 3 && game.streak > prevStreak) setTimeout(sfx.streak, 350);
  verdict.scrollIntoView({ behavior: "smooth", block: "center" });
}

// ---------- Challenge a friend ----------
// A match is 5 seeded rounds (every hero of your role, Normal, all ranks), so a friend who opens your link
// plays exactly the same rounds. Your score rides along in the link; nothing is stored on a server.
const MATCH_ROUNDS = 5;
const newSeed = () => Math.random().toString(36).slice(2, 8).toUpperCase();
function matchState() { return store.get("match", null); }
function startMatch(m) {
  store.set("match", { seed: m.seed, role: m.role, grades: [], points: 0, from: m.from || null });
  setGuarded("g-mode", "match"); store.set("gMode", "match");
  setGuarded("g-role", m.role);
  resetRun(); newRound("challenge");
}
function matchLink(m) {
  const name = (store.get("profile", {}).name || "").replace(/[^\p{L}\p{N} _.-]/gu, "").slice(0, 20);
  const me = m.grades.length >= MATCH_ROUNDS ? `-${m.points}-${m.grades.join("")}-${encodeURIComponent(name)}` : "";
  return `${location.origin}${location.pathname}#match-${m.seed}-${m.role}${me}`;
}
function safeDecode(t) { try { return decodeURIComponent(t); } catch { return t; } }
function loadMatchFromHash() {
  const x = location.hash.match(/^#match-([A-Z0-9]{4,10})-(tank|damage|support)(?:-(\d{1,4})-([SABCDF]{5})-(.*))?$/);
  if (!x) return false;
  history.replaceState(null, "", location.pathname + location.search);
  const from = x[3] ? { points: +x[3], grades: x[4].split(""), name: safeDecode(x[5] || "").slice(0, 20) || "Your friend" } : null;
  document.querySelector('nav [data-tab="challenge"]').click();
  startMatch({ seed: x[1], role: x[2], from });
  return true;
}
function renderMatchDone(m) {
  AREAS.challenge.state = "over";
  const root = $("g-round");
  root.innerHTML = "";
  const link = matchLink(m);
  const copy = el("button", { className: "primary", textContent: "Copy challenge link" });
  const msg = el("span", { className: "hint" });
  copy.onclick = async () => {
    const text = `I scored ${m.points} on a Pickwise match (${m.grades.join(" ")}). Can you beat it? ${link}`;
    try { if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); msg.textContent = "Copied! Send it to a friend."; } sfx.select(); }
    catch { msg.textContent = link; }
  };
  const again = el("button", { textContent: "New match" });
  again.onclick = () => { sfx.click(); startMatch({ seed: newSeed(), role: $("g-role").value }); };
  const f = m.from;
  const verdictText = !f ? "Send the link: your friend plays the same 5 rounds and sees your score." : m.points > f.points ? `You beat ${f.name} by ${m.points - f.points} points!` : m.points === f.points ? `A tie with ${f.name}!` : `${f.name} wins by ${f.points - m.points} points. Send a rematch!`;
  const tiles = (gs) => el("div", { className: "daily-grades" }, gs.map((g, i) => gradeTile(g, false, { style: `--i:${i}` })));
  root.append(el("div", { className: "panel daily-done match-done" },
    el("h2", {}, "Match ", el("span", { textContent: "complete" })),
    f ? el("div", { className: "match-vs" },
      el("div", {}, el("b", { textContent: "You" }), tiles(m.grades), el("div", { className: "daily-points", textContent: `${m.points} points` })),
      el("div", {}, el("b", { textContent: f.name }), tiles(f.grades), el("div", { className: "daily-points", textContent: `${f.points} points` })))
      : el("div", {}, tiles(m.grades), el("div", { className: "daily-points", textContent: `${m.points} points` })),
    el("p", { className: "hint", textContent: verdictText }),
    el("div", { className: "row" }, copy, again, msg)));
  if (f && m.points > f.points) {
    if (!m.counted) { m.counted = true; store.set("match", m); const st = progStats(); st.rivals++; store.set("stats", st); checkAchievements(); }
    setTimeout(() => confetti(innerWidth / 2, innerHeight / 3, 200), 300);
  }
}

// ---------- Weekly challenge (Daily tab) ----------
// 5 rounds, every role, Hard, the same for everyone from Monday to Sunday. It has its own leaderboard.
function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear(), w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return `${y}-W${String(w).padStart(2, "0")}`;
}
const weeklyRole = (key, i) => ["tank", "damage", "support"][Math.floor(seeded(`${key}|${i}|role`)() * 3)];

// ---------- screen readers ----------
// Results are read out from one polite live region, and every dialog is a labelled modal dialog that
// takes focus when it opens and gives it back when it closes.
const srLive = el("div", { className: "visually-hidden", id: "sr-live" });
srLive.setAttribute("aria-live", "polite"); srLive.setAttribute("role", "status");
document.body.append(srLive);
function announce(text) { srLive.textContent = ""; setTimeout(() => { srLive.textContent = text; }, 60); }
function announceVerdict(verdict) {
  const g = verdict.querySelector(".grade")?.textContent;
  const t = [...verdict.querySelectorAll(".title, .hint")].map((n) => n.textContent).join(". ");
  announce(`Grade ${g}. ${t}`);
}
function dialogA11y(modal) {
  const sheet = modal.querySelector(".sheet") || modal.firstElementChild;
  sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true");
  const head = sheet.querySelector("h2, h3");
  if (head) { head.id ||= "dlg-" + Math.random().toString(36).slice(2, 8); sheet.setAttribute("aria-labelledby", head.id); }
  const back = document.activeElement;
  requestAnimationFrame(() => (sheet.querySelector("input:not([type=checkbox]), select, .sheet-x, button") || sheet).focus({ preventScroll: true }));
  new MutationObserver((_, obs) => { if (!modal.isConnected) { obs.disconnect(); if (back?.isConnected) back.focus({ preventScroll: true }); } }).observe(document.body, { childList: true });
}
// Grade tiles that aren't played yet read as "not played" rather than a dot.
new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) for (const g of [n, ...n.querySelectorAll(".grade.empty")]) if (g.classList?.contains("empty")) g.setAttribute("aria-label", "not played"); })
  .observe(document.querySelector("main"), { childList: true, subtree: true });

// ---------- Skill rating and achievements ----------
// Rating: like chess Elo. Each graded round is a "game" against the round's difficulty (more choices, a
// ban round or a clock make it harder). An S counts as a win, an F as a loss, the rest in between.
// It starts at 1000, moves fast for the first 30 rounds and then settles. Practice and Skins don't count.
const RATING_START = 1000;
function roundDifficulty({ mode, n = 8, timed = false }) {
  if (mode === "quiz" || mode === "mapvote") return 950;
  if (mode === "perkpick") return 1000;
  return (n <= 4 ? 900 : n <= 8 ? 1050 : 1150) + (timed ? 50 : 0);
}
const ratingState = () => store.get("rating", { r: RATING_START, n: 0, peak: RATING_START, hist: [] });
function rateRound(info) {
  if (info.mode === "skins" || info.mode === "practice") return null;
  const st = ratingState();
  const s = ((GRADE_VAL[info.grade] ?? 0) / 5) * (info.hint ? HINT_MULT : 1);
  const expect = 1 / (1 + 10 ** ((roundDifficulty(info) - st.r) / 400));
  const k = st.n < 30 ? 40 : 20;
  const delta = Math.round(k * (s - expect));
  st.r += delta; st.n++; st.peak = Math.max(st.peak, st.r);
  st.hist = [...st.hist, st.r].slice(-100);
  store.set("rating", st);
  return delta;
}
function paintRating(delta = null) {
  const st = ratingState(), b = $("g-rating");
  if (!b) return;
  b.textContent = st.n ? st.r : "–";
  const d = $("g-rating-delta");
  d.textContent = delta ? (delta > 0 ? "+" : "−") + Math.abs(delta) : "";
  d.className = "rating-delta " + (delta > 0 ? "up" : delta < 0 ? "down" : "");
  if (delta) { d.classList.remove("pop"); void d.offsetWidth; d.classList.add("pop"); }
}
function sparkline(vals, w = 320, h = 80) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("class", "spark"); svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Rating over your last ${vals.length} rounds, from ${vals[0]} to ${vals.at(-1)}`);
  const lo = Math.min(...vals) - 10, hi = Math.max(...vals) + 10;
  const pts = vals.map((v, i) => `${(i / Math.max(1, vals.length - 1)) * (w - 8) + 4},${h - 4 - ((v - lo) / (hi - lo)) * (h - 8)}`).join(" ");
  const line = document.createElementNS(NS, "polyline");
  line.setAttribute("points", pts); line.setAttribute("fill", "none"); line.setAttribute("stroke", "currentColor"); line.setAttribute("stroke-width", "2.5"); line.setAttribute("stroke-linejoin", "round"); line.setAttribute("stroke-linecap", "round");
  svg.append(line);
  return svg;
}
function openRating() {
  const st = ratingState();
  const body = el("div", { className: "rating-sheet" },
    el("h2", {}, "Skill ", el("span", { textContent: "rating" })),
    el("div", { className: "run-stats" }, stat(st.n ? String(st.r) : "–", "now"), stat(String(st.peak), "best"), stat(String(st.n), "rounds rated")),
    st.hist.length >= 2 ? sparkline([RATING_START, ...st.hist].slice(-100)) : el("p", { className: "hint", textContent: "Play a few rounds to see your rating move." }),
    el("p", { className: "hint", textContent: "Works like chess ratings. Each round is a game against its difficulty: more hero choices, ban rounds and the clock make a round harder. An S counts as a win and an F as a loss. Beating a hard round moves you up more than an easy one, and the first 30 rounds move it faster while it finds your level. Practice and Skins rounds don't count." }));
  openModal(body, "rating-modal");
}

const ACHIEVEMENTS = [
  { id: "first-s", icon: "⭐", name: "First S", desc: "Get an S on any round." },
  { id: "roll-5", icon: "🔥", name: "On a roll", desc: "A streak of 5 in one run." },
  { id: "roll-10", icon: "☄️", name: "Unstoppable", desc: "A streak of 10 in one run." },
  { id: "rounds-100", icon: "💯", name: "Regular", desc: "Play 100 graded rounds." },
  { id: "flex", icon: "🎭", name: "Flex player", desc: "Get an S as tank, damage and support." },
  { id: "flawless", icon: "💎", name: "Flawless daily", desc: "Finish a daily with every round A or better." },
  { id: "week-streak", icon: "📅", name: "Every day", desc: "A 7-day daily streak." },
  { id: "weekly", icon: "🗓️", name: "Weekly warrior", desc: "Finish a weekly challenge." },
  { id: "scholar", icon: "📚", name: "Matchup scholar", desc: "10 S grades in the Counter quiz." },
  { id: "survivor", icon: "♾️", name: "Survivor", desc: "Survive 10 rounds in Infinite." },
  { id: "learned", icon: "🧠", name: "Learned from it", desc: "Clear a round from Practice my misses." },
  { id: "rival", icon: "🤝", name: "Bragging rights", desc: "Beat a friend's match score." },
  { id: "sharp", icon: "🎯", name: "Sharp", desc: "Reach a skill rating of 1300." },
];
const progStats = () => store.get("stats", { graded: 0, quizS: 0, clears: 0, sRoles: [], rivals: 0 });
function onGraded(info) {
  const st = progStats();
  if (info.mode !== "skins") st.graded++;
  if (info.mode === "quiz" && info.grade === "S") st.quizS++;
  if (info.mode === "practice" && "SA".includes(info.grade)) st.clears++;
  if (info.grade === "S" && info.role && !info.bans && !st.sRoles.includes(info.role)) st.sRoles = [...st.sRoles, info.role];
  store.set("stats", st);
  paintRating(rateRound(info));
  checkAchievements();
}
function achievementDone(id) {
  const st = progStats(), log = store.get("dailyLog", {}), all = Object.values(store.get("dailies", {}));
  switch (id) {
    case "first-s": return store.get("pickLog", []).some((r) => r.g === "S") || roundHistory.some((h) => h.grade === "S");
    case "roll-5": return game.best >= 5;
    case "roll-10": return game.best >= 10;
    case "rounds-100": return st.graded >= 100;
    case "flex": return st.sRoles.length >= 3;
    case "flawless": return Object.values(log).some((day) => Object.values(day).some((x) => x.g.length >= DAILY_ROUNDS && [...x.g].every((g) => "SA".includes(g))));
    case "week-streak": return streakInfo(log).best >= 7;
    case "weekly": return all.some((d) => d.key.includes("|weekly|") && d.grades.length >= DAILY_ROUNDS) || store.get("weekliesDone", 0) > 0;
    case "scholar": return st.quizS >= 10;
    case "survivor": return Object.values(infiniteBest()).some((r) => r.rounds >= 10);
    case "learned": return st.clears >= 1;
    case "rival": return st.rivals >= 1;
    case "sharp": return ratingState().peak >= 1300;
  }
  return false;
}
function checkAchievements() {
  const got = store.get("achievements", {});
  const fresh = ACHIEVEMENTS.filter((a) => !got[a.id] && achievementDone(a.id));
  if (!fresh.length) return;
  for (const a of fresh) got[a.id] = Date.now();
  store.set("achievements", got);
  fresh.forEach((a, i) => setTimeout(() => toast(`${a.icon} Achievement: ${a.name}`, a.desc), 700 + i * 2200));
  renderAchievements();
}
function renderAchievements() {
  const box = $("g-ach");
  if (!box) return;
  const got = store.get("achievements", {});
  const n = ACHIEVEMENTS.filter((a) => got[a.id]).length;
  $("g-ach-sum").textContent = `Achievements · ${n} of ${ACHIEVEMENTS.length}`;
  box.replaceChildren(el("div", { className: "ach-grid" }, ACHIEVEMENTS.map((a) => el("div", { className: "ach" + (got[a.id] ? " got" : ""), title: got[a.id] ? `Unlocked ${new Date(got[a.id]).toLocaleDateString()}` : "Not unlocked yet" },
    el("span", { className: "ach-icon", ariaHidden: "true", textContent: a.icon }),
    el("div", {}, el("b", { textContent: a.name }), el("span", { textContent: a.desc }), el("span", { className: "visually-hidden", textContent: got[a.id] ? " Unlocked." : " Locked." }))))));
}
// Small notice at the bottom of the screen that goes away on its own.
function toast(title, sub = "") {
  let wrap = document.querySelector(".toasts");
  if (!wrap) { wrap = el("div", { className: "toasts" }); wrap.setAttribute("role", "status"); wrap.setAttribute("aria-live", "polite"); document.body.append(wrap); }
  const t = el("div", { className: "toast" }, el("b", { textContent: title }), sub ? el("span", { textContent: sub }) : null);
  wrap.append(t);
  sfx.select?.();
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 300); }, 3800);
}

// ---------- Hint lifeline (Endless) ----------
// Once per run: name the factor that decides this round, without naming the hero. That round scores 70%.
const HINT_MULT = 0.7;
function hintText(round, ranked) {
  const { ctx } = round;
  const best = ranked[0];
  const avg = (k) => ranked.reduce((a, r) => a + (r.factors.find((f) => f.key === k)?.points || 0), 0) / ranked.length;
  const edge = best.factors.map((f) => ({ k: f.key, d: f.points - avg(f.key) })).sort((a, b) => b.d - a.d)[0];
  if (!edge || edge.d < 0.5) return "No single thing decides this one: the top choices are close, so pick what fits the comp best.";
  if (edge.k === "counters") {
    const foe = ctx.enemies.map((e) => ({ e, v: E.matchup(best.heroId, e).rating - ranked.reduce((a, r) => a + E.matchup(r.heroId, e).rating, 0) / ranked.length })).sort((a, b) => b.v - a.v)[0];
    return foe ? `Matchups decide this round. Think hardest about the enemy ${E.hero[foe.e].name}.` : "Matchups against the enemy team decide this round.";
  }
  if (edge.k === "synergy") {
    const pal = ctx.allies.map((a) => ({ a, v: (E.duo(best.heroId, a) ?? 50) })).sort((x, y) => y.v - x.v)[0];
    return pal ? `Duos decide this round. Who plays best with your ${E.hero[pal.a].name}?` : "Duos with your team decide this round.";
  }
  if (edge.k === "map") return `The map decides this round: some heroes are much better on ${E.map[ctx.mapId].name}.`;
  if (edge.k === "side") return `The side decides this round: think about what ${ctx.side === "attack" ? "attackers" : "defenders"} need here.`;
  if (edge.k === "style") return "Your team's comp style decides this round: pick the hero who fits how your team plays.";
  if (edge.k === "rank") return ctx.rank === "All" ? "Raw strength decides this round: one choice simply wins more games right now." : `Strength at ${ctx.rank} decides this round.`;
  return "Think about the enemy team first.";
}
function hintButton(round, ranked, choices) {
  const wrap = el("div", { className: "hint-life" });
  if (game.hintUsed) { wrap.append(el("span", { className: "hint", textContent: "Hint used this run." })); return wrap; }
  const b = el("button", { className: "hint-btn", type: "button", textContent: "💡 Use my hint (this round scores 70%)" });
  b.onclick = () => {
    if (AREAS[round.kind].state !== "picking") return;
    sfx.click();
    round.hintUsed = true; game.hintUsed = true; store.set("game", game);
    wrap.replaceChildren(el("p", { className: "hint-text", textContent: hintText(round, round.rankChoices(choices)) }));
  };
  wrap.append(b);
  return wrap;
}

// Counts each mode once per browser session, when the player allows it in Settings (on by default).
function countMode(mode) {
  if (!settings().usage || location.hostname === "localhost" || location.hostname === "127.0.0.1") return;
  const k = "owpa.counted." + mode;
  try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch { return; }
  bumpUsage("mode:" + mode);
}
function newRound(kind = "challenge", quiet = false) {
  countMode(kind === "daily" ? "daily-" + $("d-mode").value : $("g-mode").value);
  const isDaily = kind === "daily";
  const area = AREAS[kind];
  stopTimer(kind);
  let role = isDaily ? $("d-role").value : $("g-role").value;
  const diffKey = isDaily ? $("d-diff").value : $("g-diff").value;
  const dmode = isDaily ? $("d-mode").value : null;
  // `mode` is what history shows ("daily" for every daily); `play` is how the round plays.
  const mode = isDaily ? "daily" : $("g-mode").value;
  const play = isDaily ? (dmode === "picks" ? "endless" : dmode) : mode;
  if (isDaily) {
    store.set("dRole", role); store.set("dDiff", diffKey); store.set("dMode", dmode);
    $("d-role").closest("label").hidden = isBanPlay(play) || play === "skins" || play === "weekly";
    $("d-diff").closest("label").hidden = play === "weekly";
    labelDiff($("d-diff"), DAILY_DIFF_LABELS[play === "skins" ? "skins" : "picks"]);
  } else {
    store.set("gRole", role); store.set("gMode", mode); store.set("gDiff", diffKey);
    if (game.key !== runKey() || game.over) resetRun();
    // Bans and Skins don't depend on your role. Only Infinite and Skins have a difficulty.
    $("g-role").closest("label").hidden = isBanPlay(mode) || mode === "skins" || mode === "practice" || (mode === "match" && !!matchState()?.from);
    $("g-diff").closest("label").hidden = !usesDiff(mode);
    $("g-pool").closest("label").hidden = !POOL_MODES.has(mode);
    labelDiff($("g-diff"), DIFF_LABELS[mode === "skins" ? "skins" : "picks"]);
    paintPoolNote(mode);
  }
  if (play === "skins") return newSkinRound(kind, { quiet, diffKey });
  if (play === "mapvote") return newMapVoteRound(kind, { quiet, role });
  if (play === "perkpick") return newPerkPickRound(kind, { quiet, role });
  if (play === "quiz") return newQuizRound(kind, { quiet, role });
  const infinite = mode === "infinite";
  const weekly = play === "weekly";
  let match = null;
  if (mode === "match") {
    match = matchState();
    // A friend's match keeps its role. Your own match restarts with a new seed when you change role.
    if (match && match.role !== role && !match.from) { match = { ...match, role, seed: newSeed(), grades: [], points: 0 }; store.set("match", match); }
    if (!match) { startMatch({ seed: newSeed(), role }); return; }
    role = match.role;
    if (match.grades.length >= MATCH_ROUNDS) return renderMatchDone(match);
  }
  const diff = weekly ? DIFF.hard : match ? DIFF.normal : isDaily || infinite ? DIFF[diffKey] : POOL_DIFF;
  const root = $(area.root);
  root.innerHTML = "";
  if (play === "drill") {
    const cur = drillHeroes()[role];
    if (!cur || E.hero[cur]?.role !== role) return drillHeroPicker(root, role, (id) => { store.set("drillHero", { ...drillHeroes(), [role]: id }); resetRun(); newRound(kind); });
  }
  if (!isDaily && POOL_MODES.has(mode)) {
    const inPool = byRole(role).filter((h) => (pools[activePool] || []).includes(h.id));
    if (inPool.length < 2) return emptyPoolMessage(root, role, inPool.length);
  }

  let rand = Math.random;
  let daily = null;
  if (isDaily) {
    daily = dailyState();
    AREAS.daily.key = daily.key;
    renderDailyBoard(daily);
    if (daily.grades.length >= DAILY_ROUNDS) return renderDailyDone(daily);
    rand = seeded(`${daily.key}|${daily.grades.length}`);
    if (weekly) role = weeklyRole(daily.key, daily.grades.length);
  }
  if (match) rand = seeded(`match|${match.seed}|${match.role}|${match.grades.length}`);
  const poolIds = pools[activePool] || [];
  const usePool = usePoolFor(mode, daily) && !match;
  let practice = null;
  if (play === "practice") {
    practice = nextPractice();
    if (!practice) return emptyPracticeMessage(root);
  }
  const drawn = practice ? drawPracticeRound(practice)
    : play === "swap" ? drawSwapRound({ rand, role, rank: $("rank").value, poolIds, usePool })
    : play === "drill" ? drawDrillRound({ rand, role, rank: $("rank").value, poolIds, usePool, cur: drillHeroes()[role] })
    : drawPickRound({ rand, role, play: weekly || match ? "endless" : play, diff, rank: isDaily || match ? DAILY_RANK : $("rank").value, poolIds, usePool });
  const { m, side, allies, ctx, bans, options, ranked, choices, rankChoices, swap, drill } = drawn;
  const onHero = swap?.cur ?? drill?.cur;
  const enemies = drawn.enemies;
  if (practice) role = practice.role;
  if (isActive(kind)) setBackdrop(m.id);

  root.dataset.map = m.id;
  const minis = (ids) => el("div", { className: "minis" }, ids.map((id, i) => id
    ? el("div", { className: "mini" + (swap && id === swap.in ? " swapped-in" : ""), style: `--i:${i}` }, portrait(id), E.hero[id].name)
    : onHero ? el("div", { className: "mini you on", style: `--i:${i}` }, portrait(onHero), `You (${E.hero[onHero].name})`)
    : el("div", { className: "mini you", style: `--i:${i}` }, el("div", { className: "portrait", textContent: "?" }), "You")));
  const tags = el("div", { className: "tags" },
    daily ? el("span", { className: "tag daily", textContent: `${weekly ? "Weekly" : "Daily " + DAILY_MODE_NAME[dmode].toLowerCase()} · round ${daily.grades.length + 1} of ${DAILY_ROUNDS}` }) : null,
    weekly ? el("span", { className: "tag", textContent: ROLE_LABEL[role] }) : null,
    match ? el("span", { className: "tag daily", textContent: `Friend match · round ${match.grades.length + 1} of ${MATCH_ROUNDS}` }) : null,
    drill ? el("span", { className: "tag daily", textContent: `Hero drill · ${E.hero[drill.cur].name}` }) : null,
    (daily && !weekly) || infinite ? el("span", { className: "tag", textContent: (infinite ? "Infinite · " : "") + DNAME[diffKey] }) : null,
    practice ? el("span", { className: "tag daily", textContent: `Practice · ${practice.tries ? `missed ${practice.tries + 1} times` : "missed once"} · ${practiceQueue().length} to go` }) : null,
    swap ? el("span", { className: "tag daily", textContent: "Swap round" }) : null,
    el("span", { className: "tag", textContent: m.mode }),
    side ? el("span", { className: "tag " + side, textContent: side === "attack" ? "Attacking" : "Defending" }) : null,
    el("span", { className: "tag", textContent: ctx.rank === "All" ? "All ranks" : ctx.rank }));
  const banner = el("div", { className: "panel map-banner" }, el("div", { className: "banner-text" }, el("div", { className: "big swap", textContent: m.name }), tags, objectiveGuide(m, side)));
  root.append(banner);
  mountMapArt(banner, m.id, side);
  root.append(bans
    ? el("div", { className: "lineups" },
        el("div", { className: "panel lineup ally" }, el("h3", { textContent: "Your team" }), minis(allies)),
        el("div", { className: "panel lineup enemy ban-note" }, el("h3", { textContent: "Ban phase" }),
          el("p", { className: "hint", textContent: "The enemy team isn't locked in yet. Ban the hero who would hurt your team the most on this map. Bans remove a hero for both teams, so your own heroes aren't options." })))
    : el("div", { className: "lineups" },
        el("div", { className: "panel lineup ally" }, el("h3", { textContent: "Your team" }), minis(allies)),
        el("div", { className: "panel lineup enemy" }, el("h3", { textContent: "Enemy team" }), minis(enemies),
          swap ? el("p", { className: "swap-news" }, "Swapped: ", el("s", { textContent: E.hero[swap.out].name }), " → ", el("b", { textContent: E.hero[swap.in].name })) : null)));
  const totalRole = byRole(role).filter((h) => !ctx.allies.includes(h.id)).length;
  const title = drill ? el("div", { className: "pick-title" }, "Stay on ", el("span", { textContent: E.hero[drill.cur].name }), ", or swap?",
      el("small", { textContent: `You're on ${E.hero[drill.cur].name} as the match starts. Staying keeps your ultimate charge, so swap only when another hero from your pool is clearly better here.` }))
    : swap ? el("div", { className: "pick-title" }, "Stay on ", el("span", { textContent: E.hero[swap.cur].name }), ", or swap?",
      el("small", { textContent: `The enemy swapped ${E.hero[swap.out].name} for ${E.hero[swap.in].name}. Staying keeps your ultimate charge, so a swap has to be clearly better to be worth it.` }))
    : practice && !bans ? el("div", { className: "pick-title" }, "Pick your ", el("span", { textContent: ROLE_LABEL[role].toLowerCase() }),
      el("small", { textContent: `A round you graded ${practice.grade} before. Get an A or S to clear it from practice.` }))
    : bans ? el("div", { className: "pick-title" }, "Ban ", el("span", { textContent: "one hero" }),
      el("small", { textContent: choices.length < options.length ? `${choices.length} of ${options.length} heroes this round, picked at random. The best ban is always included.` : "Every hero not on your team." }))
    : el("div", { className: "pick-title" }, "Pick your ", el("span", { textContent: ROLE_LABEL[role].toLowerCase() }),
    usePool ? el("small", { textContent: `All ${choices.length} ${ROLE_LABEL[role].toLowerCase()} heroes from "${activePool}".` })
      : choices.length < totalRole ? el("small", { textContent: `${choices.length} of ${totalRole} ${ROLE_LABEL[role].toLowerCase()} heroes this round, picked at random. The best one is always included.` }) : null);
  root.append(title);
  const round = { kind, ctx, role, choices, diff, mode, play, daily, rankChoices, bans, practice, swap, drill, match };
  if (mode === "endless" && !daily) title.append(hintButton(round, ranked, choices));
  const grid = el("div", { className: "choices" + (bans ? " by-role" : "") });
  let keyNo = 0;
  const choiceBtn = (id, i) => {
    const b = el("button", { className: "choice" + (onHero && id === onHero ? " stay" : ""), style: `--i:${Math.min(i, 12)}` }, portrait(id), onHero && id === onHero ? `Stay on ${E.hero[id].name}` : E.hero[id].name);
    b.dataset.id = id;
    if (keyNo < 9) b.dataset.key = ++keyNo; // keyboard shortcut, shown on screens with a mouse
    b.onclick = () => reveal(id, round, grid);
    return b;
  };
  if (bans) {
    for (const r of ["tank", "damage", "support"]) {
      const ids = choices.filter((id) => E.hero[id].role === r);
      if (ids.length) grid.append(el("section", { className: "role-group role-" + r },
        el("h3", { className: "role-head" }, ROLE_LABEL[r], el("small", { textContent: ` ${ids.length}` })),
        el("div", { className: "choices" }, ids.map(choiceBtn))));
    }
  } else choices.forEach((id, i) => grid.append(choiceBtn(id, i)));
  if (isTimedPlay(play)) {
    const bar = el("div", { className: "timer" }, el("i"), el("span", { textContent: TIME_LIMIT + "s" }));
    root.append(bar);
    const t0 = performance.now();
    let lastTick = TIME_LIMIT, shown = TIME_LIMIT;
    // The bar shrinks as one animation the browser runs off the main thread; the loop below only touches
    // the page when the seconds label changes (it used to restyle and re-lay out the page every frame).
    const anim = bar.firstChild.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: TIME_LIMIT * 1000, easing: "linear", fill: "forwards" });
    const tick = (t) => {
      const left = Math.max(0, TIME_LIMIT - (t - t0) / 1000);
      round.timeLeft = left;
      const secs = Math.ceil(left);
      if (secs !== shown) { shown = secs; bar.lastChild.textContent = secs + "s"; bar.classList.toggle("low", left <= 5); }
      if (secs < lastTick && left <= 5 && left > 0) { lastTick = secs; sfx.click(); }
      if (left <= 0) { area.timer = null; reveal(null, round, grid); return; }
      area.timer.raf = requestAnimationFrame(tick);
    };
    area.timer = { raf: requestAnimationFrame(tick), anim };
  }
  root.append(grid);
  skipHiddenEntrances(grid.querySelectorAll(".choice"));
  area.state = "picking";
  if (!quiet) sfx.open();
}

function reveal(id, round, grid) {
  const area = AREAS[round.kind];
  if (area.state !== "picking") return; // ignore repeat clicks / key presses
  area.state = "revealed";
  stopTimer(round.kind);
  const { ctx, role, choices, diff, mode, daily } = round;
  const root = $(area.root);
  grid.querySelectorAll("button").forEach((b) => { b.disabled = true; b.blur(); });
  const ranked = round.rankChoices(choices);
  const best = ranked[0];
  const mine = id ? ranked.find((r) => r.heroId === id) : null;
  const grade = mine ? E.gradeRanked(ranked, id) : "F";
  const speedBonus = isTimedPlay(round.play) && mine ? Math.round((round.timeLeft / TIME_LIMIT) * 30 * (POINTS[grade] / 100)) : 0;
  const pts = Math.round((Math.round(POINTS[grade] * diff.mult) + speedBonus) * (round.hintUsed ? HINT_MULT : 1));
  const prevStreak = game.streak, prevBest = game.best;
  // Practice queue and weak-spot stats.
  if (round.practice) { updatePractice(round.practice, grade); game.lastPractice = round.practice.key; }
  else if (!round.swap && !round.drill && grade !== "S" && grade !== "A") addPractice(round, grade);
  if (!round.practice) logPick(round, grade);
  if (daily) { daily.grades.push(grade); daily.points += pts; saveDaily(daily); renderDailyBoard(daily); }
  else if (round.match) { const m = matchState(); m.grades.push(grade); m.points += pts; store.set("match", m); round.match = m; }
  else {
    game.rounds++; game.score += pts;
    game.streak = SURVIVES(grade) ? game.streak + 1 : 0;
    game.best = Math.max(game.best, game.streak);
    game.runBest = Math.max(game.runBest || 0, game.streak);
    if (mode === "infinite" && !SURVIVES(grade)) { game.over = true; game.saved = null; }
  }
  onGraded({ mode: round.practice ? "practice" : mode, grade, n: choices.length, timed: isTimedPlay(round.play), hint: round.hintUsed, role, bans: round.bans });
  const entry = { t: Date.now(), map: ctx.mapId, side: ctx.side, mode, pick: id, best: best.heroId, grade, pts, ...roundDetail(round, ranked, id) };
  roundHistory.unshift(entry);
  if (!daily) { game.log = [...(game.log || []), entry].slice(-60); }
  roundHistory = roundHistory.slice(0, 25);
  store.set("history", roundHistory);

  // Lock the choices: highlight yours and the best one.
  grid.classList.add("locked");
  const pickedBtn = id ? grid.querySelector(`[data-id="${id}"]`) : grid;
  if (id) pickedBtn.classList.add("picked");
  grid.querySelector(`[data-id="${best.heroId}"]`).classList.add("best");
  root.querySelector(".timer")?.classList.add("done");

  const max = Math.max(1, ...ranked.map((r) => Math.abs(r.score)));
  const pos = id ? ranked.findIndex((r) => r.heroId === id) + 1 : null;
  const head = id ? `${E.hero[id].name}: #${pos} of ${ranked.length} · +${pts} points` : "Time's up! · +0 points";
  const sub = !id ? `The best pick was ${E.hero[best.heroId].name}.`
    : id === best.heroId ? (round.bans ? "That's the best ban here. Nice read!" : "That's the best pick here. Nice read!") + (speedBonus ? ` (+${speedBonus} speed bonus)` : "")
    : `Best ${round.bans ? "ban" : "pick"} was ${E.hero[best.heroId].name} (${best.score > 0 ? "+" : ""}${best.score} vs your ${mine.score > 0 ? "+" : ""}${mine.score}).` + (speedBonus ? ` +${speedBonus} speed bonus.` : "");
  const verdict = el("div", { className: "panel verdict shake" }, el("div", { className: "grade " + grade, textContent: grade }),
    el("div", {}, el("div", { className: "title", textContent: head }), el("div", { className: "hint", textContent: sub })));
  const dailyDone = daily && daily.grades.length >= DAILY_ROUNDS;
  const matchDone = round.match && round.match.grades.length >= MATCH_ROUNDS;
  const runOver = !daily && game.over;
  const next = el("button", { className: "primary next-btn", textContent: dailyDone ? (daily.key.includes("|weekly|") ? "See weekly results" : "See daily results") : matchDone ? "See match results" : runOver ? "See run summary" : "Next round" });
  next.onclick = () => goNext(round.kind);
  verdict.append(el("div", { className: "next-wrap" }, next, el("div", { className: "kbd-hint", textContent: "or press Space" })));
  const rest = [
    round.bans ? el("p", { className: "hint ban-explain", textContent: "Each score shows how strong that hero would be against your team on this map. The higher it is, the more the ban helps you." }) : null,
    mine ? el("div", { className: "section-label", textContent: round.bans ? "Your ban" : "Your pick" }) : null, mine ? resultCard(mine, { open: true, grade, max, why: round.bans ? null : { ctx, role, among: choices } }) : null,
    id !== best.heroId ? el("div", { className: "section-label", textContent: round.bans ? "Best ban" : "Best pick" }) : null,
    id !== best.heroId ? resultCard(best, { open: true, grade: "S", i: 1, max }) : null,
    el("div", { className: "section-label", textContent: "All choices ranked" }),
    ...ranked.map((r, i) => resultCard(r, { i: Math.min(i + 2, 12), max, grade: E.gradeRanked(ranked, r.heroId), why: round.bans ? null : { ctx, role, among: choices } })),
    devMode && daily ? devLadder(round, ranked) : null,
  ].filter(Boolean);
  root.append(verdict, ...rest);
  announceVerdict(verdict);
  renderHistory();

  setTimeout(() => {
    if (daily && id === best.heroId) perfectRead({ title: "Perfect read!", sub: `${E.hero[id].name} was the best pick · daily round ${daily.grades.length} of ${DAILY_ROUNDS}`, portrait: portrait(id) });
    else sfx.grade(grade);
    if (!daily) renderBoard(["score", "rounds", "streak", "best"].filter((k) => k !== "best" || game.best !== prevBest));
    if (pts) floatText(pickedBtn, `+${pts}`);
    if (grade === "S" || grade === "A") { const r = verdict.getBoundingClientRect(); confetti(r.left + 60, r.top + 40, grade === "S" ? 200 : 140); }
    if (!daily && game.streak >= 3 && game.streak > prevStreak) setTimeout(sfx.streak, 350);
  }, 120);
  verdict.scrollIntoView({ behavior: "smooth", block: "center" });
}

function renderDailyDone(daily) {
  AREAS.daily.state = "idle";
  const root = $("d-round");
  root.innerHTML = "";
  const [date, dm, role, dk = "normal"] = daily.key.split("|");
  const anyRole = role === "any";
  const dn = (dm === "skins" ? SKIN_DNAME : DNAME)[dk];
  const weekly = dm === "weekly";
  const share = weekly ? `Pickwise weekly ${date}: ${daily.grades.join(" ")} · ${daily.points} pts` : `Pickwise daily ${DAILY_MODE_NAME[dm].toLowerCase()} ${date} (${anyRole ? "" : ROLE_LABEL[role] + ", "}${dn}): ${dm === "skins" ? daily.grades.map((g) => (g === "S" ? "✅" : "❌")).join("") : daily.grades.join(" ")} · ${daily.points} pts`;
  const copy = el("button", { className: "primary", textContent: "Copy my result" });
  const msg = el("span", { className: "hint" });
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(share); msg.textContent = "Copied! Paste it to your friends."; sfx.select(); }
    catch { msg.textContent = share; }
  };
  const otherModes = Object.keys(DAILY_MODE_NAME).filter((m) => m !== dm && m !== "weekly").map((m) => DAILY_MODE_NAME[m].toLowerCase());
  const what = dm === "skins" ? "skins" : isBanPlay(dm) ? "ban phases" : weekly ? "rounds" : `${ROLE_LABEL[role].toLowerCase()} scenarios`;
  root.append(el("div", { className: "panel daily-done" },
    el("h2", { textContent: weekly ? "Weekly challenge complete" : `Daily ${DAILY_MODE_NAME[dm].toLowerCase()} complete` }),
    el("div", { className: "daily-grades" }, daily.grades.map((g, i) => gradeTile(g, dm === "skins", { style: `--i:${i}` }))),
    el("div", { className: "daily-points", textContent: `${daily.points} points` }),
    el("p", { className: "hint", textContent: weekly ? "Everyone gets the same 5 rounds this week, one role at a time, on Hard. A new weekly starts Monday, and your dailies are waiting too." : `Everyone gets the same 5 ${what} on ${dn} today, so compare with your friends. A new one starts at midnight. Today's ${otherModes.join(", ").replace(/, ([^,]*)$/, " and $1")} dailies are waiting too.` }),
    el("div", { className: "row" }, copy, msg)));
  root.append(dailyLeaderboard(daily));
  checkAchievements();
  if (daily.grades.filter((g) => g === "S" || g === "A").length >= 3) setTimeout(() => confetti(innerWidth / 2, innerHeight / 3, 200), 300);
}

// ---------- dev: daily answers ----------
// Replays any day's daily (same seed as the real one) and lists every round's choices ranked, with grades,
// reasons and why each pick beats the next. Only for dev accounts, and for local testing with ?dev on localhost.
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
async function openDevDaily() {
  if (!devAllowed()) return;
  const opt = (sel, list, v) => { for (const [k, t] of list) sel.append(el("option", { value: k, textContent: t, selected: k === v })); return sel; };
  const day = el("input", { type: "date", value: todayKey(), ariaLabel: "Day" });
  const mode = opt(el("select", { ariaLabel: "Mode" }), Object.entries(DAILY_MODE_NAME), $("d-mode").value);
  const role = opt(el("select", { ariaLabel: "Role" }), Object.entries(ROLE_LABEL), $("d-role").value);
  const diff = opt(el("select", { ariaLabel: "Difficulty" }), Object.entries(DAILY_DIFF_LABELS.picks), $("d-diff").value);
  const shift = (n) => { const d = new Date(day.value + "T12:00"); d.setDate(d.getDate() + n); day.value = dayKey(d); draw(); };
  const prev = el("button", { textContent: "◀ Day before", onclick: () => shift(-1) });
  const next = el("button", { textContent: "Day after ▶", onclick: () => shift(1) });
  const out = el("div", { className: "dev-rounds" });
  const draw = async () => {
    const dm = mode.value, anyRole = isBanPlay(dm) || dm === "skins";
    role.closest("label").hidden = anyRole;
    labelDiff(diff, DAILY_DIFF_LABELS[dm === "skins" ? "skins" : "picks"]);
    const key = `${day.value}|${dm}|${anyRole ? "any" : role.value}|${diff.value}`;
    out.replaceChildren(el("p", { className: "hint", textContent: `Seed ${key}. Matches what players see that day (the daily is always All ranks).` }));
    if (dm === "skins") {
      const sd = await loadSkins();
      if (!sd) return out.append(el("p", { className: "hint", textContent: "Couldn't load the skin list." }));
      for (let i = 0; i < DAILY_ROUNDS; i++) {
        const { hero, skin, options } = drawSkin(sd, seeded(`${key}|${i}`));
        out.append(el("div", { className: "panel dev-round" }, el("h3", { textContent: `Round ${i + 1}: ${hero.name}` }),
          el("p", { className: "hint", textContent: `Skin: ${skin.name || skin.img.split("/").slice(-4, -3)[0]}. Choices: ${options.map((h) => h.name).join(", ")}.` })));
      }
      return;
    }
    const play = dm === "picks" ? "endless" : dm;
    for (let i = 0; i < DAILY_ROUNDS; i++) {
      const r = drawPickRound({ rand: seeded(`${key}|${i}`), role: role.value, play, diff: DIFF[diff.value], rank: DAILY_RANK });
      const ranked = r.rankChoices(r.choices);
      const round = { ctx: r.ctx, bans: r.bans };
      const max = Math.max(1, ...ranked.map((x) => Math.abs(x.score)));
      const cards = el("div", { className: "dev-cards" }, ranked.map((x, k) => resultCard(x, { open: k === 0, grade: E.gradeRanked(ranked, x.heroId), i: Math.min(k, 8), max })));
      const ladder = devLadder(round, ranked); ladder.open = false;
      out.append(el("details", { className: "panel dev-round", open: i === 0 },
        el("summary", {}, el("b", { textContent: `Round ${i + 1}: ${r.m.name}` }),
          el("span", { className: "tag", textContent: r.m.mode }), r.side ? el("span", { className: "tag " + r.side, textContent: r.side === "attack" ? "Attacking" : "Defending" }) : null,
          el("span", { className: "dev-best" }, "Best: ", el("b", { textContent: E.hero[ranked[0].heroId].name }), ` · ${ranked.length} choices`)),
        teamStrip("Your team", r.ctx.allies, "ally"), r.bans ? null : teamStrip("Enemy team", r.ctx.enemies, "enemy"),
        cards, ladder));
    }
  };
  for (const c of [day, mode, role, diff]) c.onchange = draw;
  const field = (t, c) => el("label", {}, t, c);
  openModal(el("div", { className: "dev-daily" },
    el("h2", {}, el("span", { className: "dev-tag", textContent: "DEV" }), " Daily ", el("span", { textContent: "answers" })),
    el("div", { className: "row dev-controls" }, field("Day", day), field("Mode", mode), field("Role", role), field("Difficulty", diff), prev, next),
    out, usagePanel()), "wide");
  draw();
}
// Dev only: anonymous play counts per mode for the last 14 days (supabase/schema.sql, part 3).
function usagePanel() {
  const box = el("details", { className: "panel dev-ladder usage-panel" }, el("summary", {}, el("span", { className: "dev-tag", textContent: "DEV" }), " Usage counts (last 14 days)"));
  box.addEventListener("toggle", async () => {
    if (!box.open || box.dataset.done) return;
    box.dataset.done = "1";
    const sb = await getClient();
    const since = new Date(Date.now() - 13 * 864e5).toISOString().slice(0, 10);
    const { data: rows, error } = sb ? await sb.from("usage_daily").select("day,event,n").gte("day", since) : { error: { message: "Sign-in isn't set up" } };
    if (error) { box.append(el("p", { className: "hint", textContent: `Not available: ${error.message}. Run part 3 of supabase/schema.sql to turn it on.` })); return; }
    const tot = {};
    for (const r of rows) tot[r.event] = (tot[r.event] || 0) + Number(r.n);
    const list = Object.entries(tot).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...list.map((x) => x[1]));
    box.append(list.length ? el("div", { className: "usage-list" }, list.map(([ev, n]) => el("div", { className: "ws-row" },
      el("b", { textContent: ev.replace(/^mode:/, "") }), el("span", { className: "hint", textContent: `${n} sessions` }), el("div", { className: "ws-bar" }, el("i", { style: `width:${(n / max) * 100}%` })))))
      : el("p", { className: "hint", textContent: "No counts yet." }));
  });
  return box;
}

// ---------- daily leaderboard ----------
// Finished dailies are posted to the Supabase table daily_scores. Everyone signed in can read the board;
// you can only write your own row. "My group" shows players who entered the same friend group code.
let boardView = store.get("boardView", "group");
function dailyLeaderboard(daily) {
  const box = el("div", { className: "panel lb-board" });
  const fill = async () => {
    box.replaceChildren(el("h3", {}, daily.key.includes("|weekly|") ? "This week's " : "Today's ", el("span", { textContent: "board" })));
    if (!authConfigured) return box.remove();
    if (!session?.user) {
      const b = el("button", { className: "primary", textContent: "Sign in to post your score" });
      b.onclick = () => openAccount();
      box.append(el("p", { className: "hint", textContent: "Sign in to see how your friends did on this daily and post your own score." }), b);
      return;
    }
    const prof = store.get("profile", {});
    const sb = await getClient();
    const name = prof.name || "Player " + session.user.id.slice(0, 4).toUpperCase();
    const mine = { user_id: session.user.id, daily_key: daily.key, points: daily.points, grades: daily.grades.join(""), name, grp: prof.group || null, updated_at: new Date().toISOString() };
    const up = await sb.from("daily_scores").upsert(mine);
    const tabs = el("div", { className: "role-tabs board-tabs" });
    const views = prof.group ? [["group", `Group ${prof.group}`], ["all", "Everyone"]] : [["all", "Everyone"]];
    if (!prof.group) boardView = "all";
    for (const [v, label] of views) {
      const b = el("button", { className: boardView === v ? "on" : "", textContent: label });
      b.onclick = () => { boardView = v; store.set("boardView", v); sfx.click(); fill(); };
      tabs.append(b);
    }
    let q = sb.from("daily_scores").select("user_id,name,points,grades").eq("daily_key", daily.key);
    if (boardView === "group" && prof.group) q = q.eq("grp", prof.group);
    const { data: rows, error } = await q.order("points", { ascending: false }).limit(50);
    if (error || up.error) { box.append(el("p", { className: "hint", textContent: `The board isn't available: ${(error || up.error).message}` })); return; }
    box.append(tabs);
    if (!prof.name || !prof.group) {
      const set = el("button", { className: "linkish", textContent: "Set your name and friend group" });
      set.onclick = () => openAccount();
      box.append(el("p", { className: "hint" }, `You're shown as "${name}". `, set));
    }
    box.append(el("ol", { className: "board-list" }, rows.map((r, i) => el("li", { className: r.user_id === session.user.id ? "me" : "", style: `--i:${i}` },
      el("span", { className: "board-n", textContent: i + 1 }), el("b", { textContent: r.name }),
      el("span", { className: "board-grades" }, [...(r.grades || "")].map((g) => isSkinsKey(daily.key) ? el("i", { className: "grade mark " + (g === "S" ? "ok" : "no"), textContent: g === "S" ? "✓" : "✗" }) : el("i", { className: "grade " + g, textContent: g }))),
      el("span", { className: "board-pts", textContent: r.points })))));
    if (rows.length === 1) box.append(el("p", { className: "hint", textContent: boardView === "group" ? "You're the first in your group today. Share the code with friends!" : "You're the first today." }));
  };
  fill().catch((e) => box.append(el("p", { className: "hint", textContent: `The board isn't available: ${e.message || e}` })));
  return box;
}

function goNext(kind) {
  sfx.click();
  if (kind === "challenge" && game.over && AREAS.challenge.state === "revealed") renderRunOver();
  else if (kind === "challenge" && AREAS.challenge.state === "over") { resetRun(); newRound(kind); }
  else newRound(kind);
  scrollTo({ top: 0, behavior: "smooth" });
}
$("g-new").onclick = () => { sfx.click(); if (game.over && AREAS.challenge.state === "revealed") renderRunOver(); else newRound("challenge"); };
$("g-restart").onclick = () => {
  sfx.click();
  const log = AREAS.challenge.state === "over" ? [] : game.log || []; // a finished Infinite run already showed its review
  resetRun(); newRound("challenge");
  if (log.length) openModal(runReview(log), "review-sheet");
};
// Switching mode (or role, difficulty, pool) mid-run starts a new run, so ask first unless turned off.
function confirmSwitch(kind, id, onYes, onNo) {
  const daily = kind === "daily";
  const done = daily ? (store.get("dailies", {})[AREAS.daily.key]?.grades.length || 0) : 0;
  const midRun = daily ? done > 0 && done < DAILY_ROUNDS : game.rounds > 0 && !game.over && (id === "g-pool" || id === "g-friend" || game.key !== runKey());
  if (!midRun || store.get(daily ? "noWarnDaily" : "noWarnRun", false)) return onYes();
  let answered = false;
  const skip = el("label", { className: "check" }, el("input", { type: "checkbox" }), " Don't show this again");
  const yes = el("button", { className: "primary", textContent: daily ? "Switch" : "Switch and start over" });
  const no = el("button", { textContent: daily ? "Keep playing" : "Keep my run" });
  const box = el("div", { className: "confirm" },
    el("h2", {}, daily ? "Leave this " : "Start a ", el("span", { textContent: daily ? "daily?" : "new run?" })),
    el("p", { textContent: daily
      ? `You're ${done} of ${DAILY_ROUNDS} rounds into this daily. Your progress is saved, so you can switch back and finish it later today.`
      : `Switching now resets your score (${game.score}) and streak (${game.streak}) after ${game.rounds} round${game.rounds === 1 ? "" : "s"}. The rounds you played stay in Recent rounds.` }),
    skip, el("div", { className: "row" }, yes, no));
  const close = openModal(box, "confirm-sheet", () => { if (!answered) onNo(); });
  yes.onclick = () => { answered = true; if (skip.firstChild.checked) store.set(daily ? "noWarnDaily" : "noWarnRun", true); close(); onYes(); };
  no.onclick = () => { close(); };
}
// Last confirmed value of each guarded select, so "Cancel" can put it back.
const guardPrev = {};
// Set a guarded select from code (not by the player), keeping its "previous" value in step.
function setGuarded(id, value) { $(id).value = value; if (id in guardPrev) guardPrev[id] = value; }
function guardSelects(kind, ids, apply) {
  const prev = guardPrev;
  for (const id of ids) prev[id] = $(id).value;
  for (const id of ids) $(id).addEventListener("change", () => {
    const next = $(id).value;
    // The pool select is also set by other tabs, so its "previous" value is always the active pool.
    confirmSwitch(kind, id, () => { prev[id] = next; apply(id); }, () => { $(id).value = id === "g-pool" ? activePool : prev[id]; });
  });
}
guardSelects("challenge", ["g-mode", "g-role", "g-diff", "g-pool"], (id) => (id === "g-pool" ? setActivePool($("g-pool").value) : newRound("challenge")));
guardSelects("daily", ["d-mode", "d-role", "d-diff"], () => newRound("daily"));
$("rank").addEventListener("change", () => { if (game.key !== runKey()) newRound("challenge", true); });
// Hero rounds: 1–9 pick the card with that number; typing a name jumps to the first hero it matches
// (press Enter to lock it in). Typed letters reset after a short pause.
let typed = "", typedAt = 0;
function heroKeys(kind, e) {
  const cards = [...$(AREAS[kind].root).querySelectorAll(".choices .choice:not(:disabled)")];
  if (!cards.length) return false;
  if (/^[1-9]$/.test(e.key)) { cards[+e.key - 1]?.click(); return true; }
  if (!/^[a-z.:' ]$/i.test(e.key) || (e.key === " " && !typed)) return false;
  typed = (performance.now() - typedAt > 900 ? "" : typed) + e.key.toLowerCase();
  typedAt = performance.now();
  const plain = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const hit = cards.find((c) => plain(c.textContent.trim()).startsWith(typed)) || cards.find((c) => plain(c.textContent).includes(typed));
  if (hit) { hit.focus({ preventScroll: true }); hit.scrollIntoView({ block: "nearest" }); }
  return true;
}
// Space (or Enter) starts the next round once a pick is revealed.
addEventListener("keydown", (e) => {
  const kind = isActive("challenge") ? "challenge" : isActive("daily") ? "daily" : null;
  if (!kind || document.querySelector(".modal")) return;
  if (e.target.matches?.("input, select, textarea")) return;
  const st = AREAS[kind].state;
  if ((e.code === "Space" || e.key === "Enter") && (st === "revealed" || st === "over")) { e.preventDefault(); goNext(kind); }
  else if (st === "picking" && /^[1-4]$/.test(e.key) && $(AREAS[kind].root).querySelector(".skin-choices, .vote-choices, .perk-choices")) { $(AREAS[kind].root).querySelectorAll(".skin-choices button, .vote-choices button, .perk-choices button")[+e.key - 1]?.click(); }
  else if (st === "picking" && !e.ctrlKey && !e.metaKey && !e.altKey && heroKeys(kind, e)) e.preventDefault();
  else if (e.code === "Space" && st === "picking") e.preventDefault(); // never re-trigger a focused hero
});
document.querySelector('[data-tab="challenge"]').addEventListener("click", () => {
  // The active pool may have changed in another tab: start a fresh run if so.
  if (game.key !== runKey() || !$("g-round").children.length) newRound("challenge", true); else paintPoolNote();
  setBackdrop($("g-round").dataset.map || mapSelect.value);
});
document.querySelector('[data-tab="daily"]').addEventListener("click", () => { if (AREAS.daily.state === "idle" && !$("d-round").children.length) newRound("daily", true); setBackdrop($("d-round").dataset.map || mapSelect.value); });
document.querySelector('[data-tab="custom"]').addEventListener("click", () => { lastMap = null; renderCustom(); });
// Timed rounds only run while their tab is open (a daily round comes back the same, with a fresh clock).
document.querySelectorAll("nav button").forEach((b) => b.addEventListener("click", () => {
  for (const kind of ["challenge", "daily"]) if (b.dataset.tab !== kind && AREAS[kind].timer && AREAS[kind].state === "picking") newRound(kind, true);
}));

// ---------- Skins mode (Challenge and Daily): guess the hero from a cropped skin image ----------
// Skin list and images come from the Overwatch Wiki (scripts/fetch_skins.py). Easy/Medium/Hard show a
// large/medium/tiny random piece of the image; the whole skin is revealed after you answer.
// scale = how far the crop is zoomed in: Easy shows about 40% of the image's width, Medium 22%, Hard 12%.
const CROP = { easy: { scale: 2.5, width: 1000, mult: 1 }, normal: { scale: 4.5, width: 1400, mult: 1.5 }, hard: { scale: 8.3, width: 2000, mult: 2 } };
// A canvas that shows a zoomed piece of the image, centered on a spot that isn't empty background.
// Returns the element, with .reveal() to animate out to the whole image.
function skinCanvas(src, scale, rand, onFail) {
  const wrap = el("div", { className: "skin-zoom" });
  const cv = el("canvas", { className: "skin-img", ariaLabel: "A hero skin, cropped" });
  cv.setAttribute("role", "img");
  wrap.append(cv);
  for (const ev of ["contextmenu", "dragstart", "selectstart"]) wrap.addEventListener(ev, (e) => e.preventDefault());
  const img = new Image();
  img.crossOrigin = "anonymous"; img.referrerPolicy = "no-referrer";
  let cur = scale, fx = 0.5, fy = 0.4, ready = false;
  const draw = () => {
    if (!ready || !cv.isConnected) return;
    const r = wrap.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext("2d");
    g.clearRect(0, 0, W, H);
    // Fit the whole image in 92% of the frame, then zoom in around the chosen spot.
    const fit = Math.min((W * 0.92) / img.width, (H * 0.92) / img.height);
    const iw = img.width * fit, ih = img.height * fit, ix = (W - iw) / 2, iy = (H - ih) / 2;
    const px = ix + fx * iw, py = iy + fy * ih; // the spot, in canvas pixels
    // At full zoom the spot sits in the middle; at scale 1 everything is back in place.
    const t = (cur - 1) / Math.max(0.001, scale - 1);
    const cx = px + (W / 2 - px) * t, cy = py + (H / 2 - py) * t;
    g.imageSmoothingQuality = "high";
    g.setTransform(cur, 0, 0, cur, cx - px * cur, cy - py * cur);
    g.drawImage(img, ix, iy, iw, ih);
    g.setTransform(1, 0, 0, 1, 0, 0);
  };
  img.onload = () => {
    // Pick a spot on the hero: sample a small copy and keep points that are mostly opaque.
    try {
      const S = 48, c = document.createElement("canvas"); c.width = S; c.height = S;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0, S, S);
      const a = g.getImageData(0, 0, S, S).data;
      // Skins sit on a plain backdrop: a pixel counts as "hero" if it's solid and far from the average edge color.
      const edge = [0, 0, 0]; let en = 0;
      for (let i = 0; i < S; i++) for (const [x, y] of [[i, 0], [i, S - 1], [0, i], [S - 1, i]]) { const k = (y * S + x) * 4; edge[0] += a[k]; edge[1] += a[k + 1]; edge[2] += a[k + 2]; en++; }
      edge.forEach((v, i) => (edge[i] = v / en));
      const hero = (x, y) => { const k = (y * S + x) * 4; return a[k + 3] > 200 && Math.hypot(a[k] - edge[0], a[k + 1] - edge[1], a[k + 2] - edge[2]) > 55; };
      const r = Math.max(1, Math.round(S / scale / 3)); // about half a crop around the spot
      const spots = [];
      // Skin shots have the hero standing in the middle, so only look near the center column.
      for (let y = Math.round(S * 0.12); y < S * 0.8; y++) for (let x = Math.round(S * 0.4); x <= S * 0.6; x++) {
        let on = 0, n = 0;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= S || xx >= S) continue; n++; if (hero(xx, yy)) on++; }
        spots.push([on / n, x / S, y / S]);
      }
      spots.sort((p, q) => q[0] - p[0]);
      const good = spots.filter((sp) => sp[0] >= 0.6);
      const from = good.length >= 6 ? good : spots.slice(0, Math.max(6, Math.round(spots.length * 0.25)));
      if (from.length) [, fx, fy] = from[Math.floor(rand() * from.length)];
      else { fx = 0.3 + rand() * 0.4; fy = 0.18 + rand() * 0.52; }
    } catch { fx = 0.3 + rand() * 0.4; fy = 0.18 + rand() * 0.52; }
    ready = true; draw(); cv.classList.add("in");
  };
  img.onerror = onFail;
  img.src = src;
  const ro = new ResizeObserver(draw); ro.observe(wrap);
  wrap.reveal = () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { cur = 1; draw(); return; }
    const t0 = performance.now(), from = cur;
    const step = (t) => { const k = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 3); cur = from + (1 - from) * e; draw(); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  return wrap;
}
let skinData = null;
const badSkins = new Set();
async function loadSkins() {
  if (!skinData) skinData = fetch("data/skins.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return skinData;
}
const skinCredit = (sd) => el("p", { className: "credit" }, "Skin list and images from the ", el("a", { href: sd.source, target: "_blank", rel: "noopener", textContent: "Overwatch Wiki" }), ". Skin art © Blizzard Entertainment.");
// Picks the hero, one of their skins, and three decoys from the same role (so portrait colors don't give it away).
function drawSkin(sd, rand) {
  const rpick = (arr) => arr[Math.floor(rand() * arr.length)];
  const rshuffle = (arr) => arr.map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const pool = heroes.filter((h) => sd.heroes[h.id]?.length);
  let hero, skin;
  for (let tries = 0; tries < 20 && !skin; tries++) {
    hero = rpick(pool);
    const ok = sd.heroes[hero.id].filter((x) => !badSkins.has(x.img));
    if (ok.length) skin = rpick(ok);
  }
  const decoys = rshuffle(pool.filter((h) => h.id !== hero.id && h.role === hero.role)).slice(0, 3);
  return { hero, skin, options: rshuffle([hero, ...decoys]) };
}
const skinSrc = (skin, crop) => skin.img.replace(/scale-to-width-down\/\d+/, "scale-to-width-down/" + crop.width);
const preloaded = new Map();
function preloadSkin(skin, crop) {
  const src = skinSrc(skin, crop);
  if (preloaded.has(src)) return;
  const img = new Image(); img.crossOrigin = "anonymous"; img.referrerPolicy = "no-referrer"; img.src = src; // same mode as the canvas, so the cached copy is reused
  preloaded.set(src, img);
  if (preloaded.size > 12) preloaded.delete(preloaded.keys().next().value);
}
async function newSkinRound(kind, { quiet = false, diffKey = "normal" } = {}) {
  const area = AREAS[kind], root = $(area.root), isDaily = kind === "daily";
  const token = (area.token = Math.random());
  area.state = "loading";
  const sd = await loadSkins();
  if (area.token !== token) return;
  root.innerHTML = "";
  delete root.dataset.map;
  if (!sd) { area.state = "idle"; root.append(el("div", { className: "panel empty-report" }, el("h3", { textContent: "Couldn't load the skin list" }), el("p", { className: "hint", textContent: "Check your connection and try again." }))); return; }
  let rand = Math.random, daily = null;
  if (isDaily) {
    daily = dailyState();
    AREAS.daily.key = daily.key;
    renderDailyBoard(daily);
    if (daily.grades.length >= DAILY_ROUNDS) return renderDailyDone(daily);
    rand = seeded(`${daily.key}|${daily.grades.length}`);
  }
  // Challenge rounds use the skin that was preloaded during the last round, when there is one.
  const next = !isDaily && area.nextSkin?.diffKey === diffKey && !badSkins.has(area.nextSkin.skin.img) ? area.nextSkin : null;
  area.nextSkin = null;
  const { hero, skin, options } = next || drawSkin(sd, rand);
  const crop = CROP[diffKey] || CROP.normal;
  const round = { kind, skins: true, hero: hero.id, skin, daily, diffKey, crop };
  // Start downloading the next skin now, so the next round doesn't open on an empty frame.
  if (isDaily) { if (daily.grades.length + 1 < DAILY_ROUNDS) preloadSkin(drawSkin(sd, seeded(`${daily.key}|${daily.grades.length + 1}`)).skin, crop); }
  else { area.nextSkin = { ...drawSkin(sd, Math.random), diffKey }; preloadSkin(area.nextSkin.skin, crop); }
  // The skin is drawn on a canvas: only the cropped piece is ever on screen, and there's no <img> to drag or open.
  const zoom = skinCanvas(skinSrc(skin, crop), crop.scale, rand,
    () => { badSkins.add(skin.img); if (area.token === token && area.state === "picking") newSkinRound(kind, { quiet: true, diffKey }); });
  const frame = el("div", { className: "panel skin-frame" }, el("div", { className: "skin-glow" }), zoom,
    el("div", { className: "skin-caption", textContent: "Whose skin is this?" }));
  const grid = el("div", { className: "choices skin-choices" });
  options.forEach((h, i) => {
    const b = el("button", { className: "choice", style: `--i:${i}` }, el("span", { className: "key-num", textContent: i + 1 }), portrait(h.id), h.name);
    b.dataset.id = h.id;
    b.onclick = () => answerSkin(h.id, round, { grid, frame, zoom });
    grid.append(b);
  });
  const tags = el("div", { className: "tags skin-tags" },
    daily ? el("span", { className: "tag daily", textContent: `Daily skins · round ${daily.grades.length + 1} of ${DAILY_ROUNDS}` }) : null,
    el("span", { className: "tag", textContent: `${SKIN_DNAME[diffKey]} crop` }));
  root.append(el("div", { className: "skin-stage" }, frame, el("div", { className: "skin-side" }, tags, grid, el("div", { className: "skin-result" }))), skinCredit(sd));
  area.state = "picking";
  if (!quiet) sfx.open();
}
function answerSkin(id, round, { grid, frame, zoom }) {
  const area = AREAS[round.kind];
  if (area.state !== "picking") return;
  area.state = "revealed";
  const { daily } = round;
  const right = id === round.hero;
  const h = E.hero[round.hero];
  grid.classList.add("locked");
  grid.querySelectorAll("button").forEach((b) => { b.disabled = true; b.blur(); });
  const picked = grid.querySelector(`[data-id="${id}"]`);
  picked.classList.add("picked");
  grid.querySelector(`[data-id="${round.hero}"]`).classList.add("best");
  zoom.reveal(); // zoom out to the whole skin
  const grade = right ? "S" : "F";
  const pts = right ? Math.round(100 * round.crop.mult) : 0;
  const prevStreak = game.streak;
  if (daily) { daily.grades.push(grade); daily.points += pts; saveDaily(daily); renderDailyBoard(daily); }
  else {
    game.rounds++; game.score += pts;
    game.streak = right ? game.streak + 1 : 0;
    game.best = Math.max(game.best, game.streak);
    game.runBest = Math.max(game.runBest || 0, game.streak);
  }
  onGraded({ mode: "skins", grade });
  frame.querySelector(".skin-caption").replaceChildren(el("b", { textContent: h.name }), ` · ${round.skin.n}${/skin$/i.test(round.skin.n) ? "" : " skin"}`);
  frame.classList.add(right ? "right" : "wrong");
  const dailyDone = daily && daily.grades.length >= DAILY_ROUNDS;
  const next = el("button", { className: "primary next-btn", textContent: dailyDone ? "See daily results" : "Next skin" });
  next.onclick = () => goNext(round.kind);
  $(area.root).querySelector(".skin-result").replaceChildren(el("div", { className: "panel verdict" + (right ? "" : " shake") },
    el("div", { className: "grade mark " + (right ? "ok" : "no"), textContent: right ? "✓" : "✗" }),
    el("div", {}, el("div", { className: "title", textContent: right ? `Yes, it's ${h.name}! +${pts}` : `It was ${h.name}` }),
      el("div", { className: "hint", textContent: right ? (!daily && game.streak >= 3 ? `${game.streak} in a row!` : "Nice eye.") : `You picked ${E.hero[id].name}.${daily ? "" : " Streak reset."}` })),
    el("div", { className: "next-wrap" }, next, el("div", { className: "kbd-hint", textContent: "or press Space" }))));
  sfx.grade(grade);
  if (right) floatText(picked, `+${pts}`);
  if (!daily) renderBoard(right ? ["score", "rounds", "streak", "best"] : ["rounds", "streak"]);
  if (!daily && right && game.streak >= 5 && game.streak % 5 === 0 && game.streak > prevStreak) { const r = frame.getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + 60, 160); }
}

// ---------- Map vote (Challenge): you're locked on a hero, vote for the best of 3 maps + Random ----------
// Score for a map = that hero's win rate on it minus their win rate on all maps (data is all ranks).
// Random averages every map, because the game picks any map when Random wins the vote.
function mapDelta(heroId, mapId) {
  const ms = data.stats.byMap[mapId]?.[heroId], all = data.stats.byTier.All[heroId];
  return ms && all ? Math.round((ms.win - all.win) * 10) / 10 : 0;
}
function randomDelta(heroId) {
  const ds = data.maps.map((m) => mapDelta(heroId, m.id));
  return Math.round((ds.reduce((a, b) => a + b, 0) / Math.max(1, ds.length)) * 10) / 10;
}
function voteHeroPicker(root, role, inPool, onPick) {
  AREAS.challenge.state = "idle";
  root.append(el("div", { className: "pick-title" }, "Lock in ", el("span", { textContent: "your hero" }),
    el("small", { textContent: `You're already on this hero in the lobby. Then vote for the map where they do best. Heroes from "${activePool}".` })));
  const grid = el("div", { className: "choices" });
  inPool.forEach((h, i) => {
    const b = el("button", { className: "choice", style: `--i:${i}` }, portrait(h.id), h.name);
    b.onclick = () => { sfx.select(); onPick(h.id); };
    grid.append(b);
  });
  root.append(grid);
}
function newMapVoteRound(kind, { quiet = false, role }) {
  const area = AREAS[kind], root = $(area.root);
  root.innerHTML = "";
  delete root.dataset.map;
  const inPool = byRole(role).filter((h) => (pools[activePool] || []).includes(h.id));
  if (!inPool.length) return emptyPoolMessage(root, role, 0, 1);
  const saved = store.get("voteHero", {});
  const heroId = inPool.some((h) => h.id === saved[role]) ? saved[role] : null;
  if (!heroId) return voteHeroPicker(root, role, inPool, (id) => { store.set("voteHero", { ...saved, [role]: id }); newMapVoteRound(kind, { role }); });
  const h = E.hero[heroId];
  // Three maps, from different modes when possible, like the in-game vote.
  const modes = shuffle([...new Set(data.maps.map((m) => m.mode))]).slice(0, 3);
  let maps = modes.map((md) => pick(data.maps.filter((m) => m.mode === md)));
  while (maps.length < 3) maps.push(pick(data.maps.filter((m) => !maps.includes(m))));
  const options = [...maps.map((m) => ({ key: m.id, map: m, delta: mapDelta(heroId, m.id) })), { key: "random", map: null, delta: randomDelta(heroId) }];
  const ranked = [...options].sort((a, b) => b.delta - a.delta).map((o) => ({ heroId: o.key, score: Math.round(o.delta * 10), o }));
  const round = { kind, heroId, role, options, ranked, mode: "mapvote" };
  // Your streak carries over when you switch heroes between votes: each vote is judged for the hero you're on.
  // Switching while maps are on screen draws new maps, so it counts as skipping that vote and resets the streak.
  const change = el("button", { className: "ghost small", textContent: "Change hero" });
  const skipping = () => AREAS[kind].state === "picking" && game.streak > 0;
  change.title = "Switching heroes keeps your streak between votes. Switching now skips this vote and resets it.";
  change.onclick = () => {
    sfx.click();
    if (skipping()) { game.streak = 0; store.set("game", game); renderBoard(["streak"]); }
    store.set("voteHero", { ...saved, [role]: null }); newMapVoteRound(kind, { role });
  };
  root.append(el("div", { className: "panel vote-head" }, portrait(heroId),
    el("div", { className: "vote-head-text" }, el("div", { className: "big", textContent: h.name }), el("span", { className: "hint", textContent: "is locked in. Which map do you vote for?" })), change));
  root.append(el("div", { className: "pick-title" }, "Vote for ", el("span", { textContent: "a map" }),
    el("small", { textContent: "3 maps and Random, as in the game. Pick the one where your hero wins the most." })));
  const grid = el("div", { className: "vote-choices" });
  options.forEach((o, i) => {
    const img = o.map && mapImages[o.map.id]?.[0];
    const b = el("button", { className: "vote-card" + (o.map ? "" : " random"), style: `--i:${i}` },
      el("span", { className: "key-num", textContent: i + 1 }),
      img ? artImg(img, { src: sized(img, 480), loading: "lazy" }) : el("div", { className: "vote-dice", textContent: "?" }),
      el("span", { className: "vote-name" }, el("b", { textContent: o.map ? o.map.name : "Random" }), el("small", { textContent: o.map ? o.map.mode : "Any map" })));
    b.dataset.id = o.key;
    b.onclick = () => castVote(o.key, round, grid);
    grid.append(b);
  });
  root.append(grid, el("div", { className: "vote-result" }));
  area.state = "picking";
  if (!quiet) sfx.open();
}
async function castVote(key, round, grid) {
  const area = AREAS[round.kind];
  if (area.state !== "picking") return;
  area.state = "revealed";
  const { ranked, heroId } = round;
  grid.classList.add("locked");
  grid.querySelectorAll("button").forEach((b) => { b.disabled = true; b.blur(); });
  const best = ranked[0], mine = ranked.find((r) => r.heroId === key);
  const grade = E.gradeRanked(ranked, key);
  const pts = POINTS[grade];
  const prevStreak = game.streak, prevBest = game.best;
  game.rounds++; game.score += pts;
  game.streak = SURVIVES(grade) ? game.streak + 1 : 0;
  game.best = Math.max(game.best, game.streak);
  game.runBest = Math.max(game.runBest || 0, game.streak);
  onGraded({ mode: "mapvote", grade });
  const name = (k) => (k === "random" ? "Random" : E.map[k].name);
  const picked = grid.querySelector(`[data-id="${key}"]`);
  picked.classList.add("picked");
  grid.querySelector(`[data-id="${best.heroId}"]`).classList.add("best");
  ranked.forEach((r) => grid.querySelector(`[data-id="${r.heroId}"]`).append(el("span", { className: "vote-delta " + (r.o.delta >= 0 ? "up" : "down"), textContent: signed1(r.o.delta) + "%" })));
  const entry = { t: Date.now(), map: key, side: null, mode: "mapvote", pick: heroId, best: heroId, grade, pts, vote: key, voteBest: best.heroId };
  roundHistory.unshift(entry); roundHistory = roundHistory.slice(0, 25); store.set("history", roundHistory);
  game.log = [...(game.log || []), entry].slice(-60);
  const h = E.hero[heroId], all = data.stats.byTier.All[heroId]?.win;
  const head = `${name(key)}: #${ranked.indexOf(mine) + 1} of 4 · +${pts} points`;
  const sub = key === best.heroId ? `That's the best vote for ${h.name}. Nice read!` : `Best vote was ${name(best.heroId)} (${signed1(best.o.delta)}% vs your ${signed1(mine.o.delta)}%).`;
  const next = el("button", { className: "primary next-btn", textContent: "Next vote" });
  next.onclick = () => goNext(round.kind);
  const verdict = el("div", { className: "panel verdict" + (grade === "S" ? "" : " shake") }, el("div", { className: "grade " + grade, textContent: grade }),
    el("div", {}, el("div", { className: "title", textContent: head }), el("div", { className: "hint", textContent: sub })),
    el("div", { className: "next-wrap" }, next, el("div", { className: "kbd-hint", textContent: "or press Space" })));
  const kit = await kitOf(heroId);
  const explain = el("div", { className: "vote-explain" }, el("p", { className: "hint", textContent: `Each % is how ${h.name}'s win rate on that map compares with their ${all ?? "?"}% on all maps (all ranks). Random is the average over every map, since the game could land anywhere.` }),
    ranked.map((r, i) => {
      const o = r.o;
      let tips, fit = [];
      if (o.map) {
        const ms = data.stats.byMap[o.map.id]?.[heroId]?.win;
        const statLine = ms != null ? `**${ms}%** win rate on ${o.map.name} vs **${all}%** on all maps (${signed1(o.delta)}).` : `No win rate for ${h.name} on ${o.map.name} yet.`;
        tips = mapTips(h, o.map, kit, statLine, CONTROL_POINTS[o.map.id]).slice(0, 2);
        fit = mapFit(h, o.map, kit, mapTraits[o.map.id]);
      } else {
        const ds = data.maps.map((m) => ({ m, d: mapDelta(heroId, m.id) })).sort((a, b) => b.d - a.d);
        tips = [`**Average ${signed1(o.delta)}%.** Random can land on any of ${ds.length} maps.`,
          `**Best case:** ${ds.slice(0, 3).map((x) => `${x.m.name} (${signed1(x.d)})`).join(", ")}.`,
          `**Worst case:** ${ds.slice(-3).reverse().map((x) => `${x.m.name} (${signed1(x.d)})`).join(", ")}.`,
          o.delta >= best.o.delta ? "None of the listed maps beat the average here, so Random is the safest vote." : "A listed map beats the average, so voting Random gives that edge away."];
      }
      return el("details", { className: "panel vote-row" + (r.heroId === key ? " mine" : "") + (i === 0 ? " top" : ""), open: i === 0 || r.heroId === key },
        el("summary", {}, el("span", { className: "hd-rank", textContent: "#" + (i + 1) }), el("b", { textContent: name(r.heroId) }),
          o.map ? el("span", { className: "tag", textContent: o.map.mode }) : null,
          el("span", { className: "vote-delta " + (o.delta >= 0 ? "up" : "down"), textContent: signed1(o.delta) + "%" }),
          r.heroId === key ? el("span", { className: "tag daily", textContent: "Your vote" }) : null),
        el("ul", { className: "htp" }, tips.map((x) => el("li", {}, ...rich(x)))),
        fit.length ? el("div", { className: "fit-head", textContent: `Why ${h.name} fits ${o.map.name} (or doesn't)` }) : null,
        fit.length ? el("ul", { className: "fit-list" }, fit.map((f) => el("li", { className: f.good === true ? "ok" : f.good === false ? "no" : "mid" },
          el("span", { className: "fit-mark", textContent: f.good === true ? "✓" : f.good === false ? "✗" : "•", ariaHidden: "true" }), el("span", {}, ...rich(f.text))))) : null);
    }));
  $(AREAS[round.kind].root).querySelector(".vote-result").replaceChildren(verdict, explain);
  announceVerdict(verdict);
  renderHistory();
  sfx.grade(grade);
  renderBoard(["score", "rounds", "streak", "best"].filter((k) => k !== "best" || game.best !== prevBest));
  if (pts) floatText(picked, `+${pts}`);
  if (grade === "S") { const r = verdict.getBoundingClientRect(); confetti(r.left + 60, r.top + 40, 160); }
  if (game.streak >= 3 && game.streak > prevStreak) setTimeout(sfx.streak, 350);
  verdict.scrollIntoView({ behavior: "smooth", block: "center" });
}

// ---------- Perk pick (Challenge): given the map and both teams, pick the best minor and major perk ----------
// Scored with the same rules of thumb as the Best perks panels (perks.js). A pair's score is minor + major,
// and the 4 possible pairs are graded like any other ranked choice.
function newPerkPickRound(kind, { quiet = false, role }) {
  const area = AREAS[kind], root = $(area.root);
  root.innerHTML = "";
  const inPool = byRole(role).filter((h) => (pools[activePool] || []).includes(h.id) && perkData?.heroes?.[h.id]);
  if (!inPool.length) return emptyPoolMessage(root, role, 0, 1);
  const you = pick(inPool).id;
  const m = pick(data.maps);
  const side = SIDED.has(m.mode) ? pick(["attack", "defense"]) : null;
  if (isActive(kind)) setBackdrop(m.id);
  root.dataset.map = m.id;
  const draw = (avoid) => { const used = new Set(avoid); return (r) => { const h = pick(byRole(r).filter((x) => !used.has(x.id))); used.add(h.id); return h.id; }; };
  const youIndex = ROLE_SLOTS.indexOf(role);
  const drawAlly = draw([you]);
  const allies = ROLE_SLOTS.map((r, i) => (i === youIndex ? you : drawAlly(r)));
  const drawEnemy = draw([]);
  const enemies = ROLE_SLOTS.map((r) => drawEnemy(r));
  const pctx = perkCtx({ mapId: m.id, allies: allies.filter((x) => x !== you), enemies });
  const r = rankPerks(E, perkData, you, pctx);
  const pairs = [];
  r.minor.forEach((a) => r.major.forEach((b) => pairs.push({ heroId: `${a.perk.name}|${b.perk.name}`, score: Math.round((a.score + b.score) * 10) / 10, a, b })));
  pairs.sort((x, y) => y.score - x.score);
  const round = { kind, you, m, side, allies, enemies, pctx, r, pairs, pick: {} };
  const minis = (ids) => el("div", { className: "minis" }, ids.map((id, i) => el("div", { className: "mini" + (id === you ? " you" : ""), style: `--i:${i}` }, portrait(id), id === you ? `You: ${E.hero[id].name}` : E.hero[id].name)));
  const banner = el("div", { className: "panel map-banner" }, el("div", { className: "banner-text" }, el("div", { className: "big swap", textContent: m.name }),
    el("div", { className: "tags" }, el("span", { className: "tag", textContent: m.mode }), side ? el("span", { className: "tag " + side, textContent: side === "attack" ? "Attacking" : "Defending" }) : null,
      el("span", { className: "tag", textContent: "Perk pick" })), objectiveGuide(m, side)));
  root.append(banner);
  mountMapArt(banner, m.id, side);
  root.append(el("div", { className: "lineups" },
    el("div", { className: "panel lineup ally" }, el("h3", { textContent: "Your team" }), minis(allies)),
    el("div", { className: "panel lineup enemy" }, el("h3", { textContent: "Enemy team" }), minis(enemies))));
  root.append(el("div", { className: "pick-title" }, "Pick ", el("span", { textContent: `${E.hero[you].name}'s perks` }),
    el("small", { textContent: "One minor perk (level 2) and one major perk (level 3). Pick both to lock in. Keys 1 to 4 work too." })));
  const grid = el("div", { className: "perk-choices" });
  [["minor", "Minor perk · level 2"], ["major", "Major perk · level 3"]].forEach(([tier, label]) => {
    const row = el("div", { className: "perk-choice-row" }, el("div", { className: "perk-tier-head", textContent: label }));
    // Shown in wiki order, not best first.
    perkData.heroes[you][tier].forEach((p, i) => {
      const b = el("button", { className: "perk-choice", style: `--i:${i}` }, el("span", { className: "key-num", textContent: (tier === "minor" ? 1 : 3) + i }),
        el("b", { textContent: p.name }), el("span", { className: "perk-desc", textContent: p.desc }));
      b.dataset.tier = tier; b.dataset.name = p.name;
      b.onclick = () => {
        if (area.state !== "picking") return;
        sfx.select();
        round.pick[tier] = p.name;
        row.querySelectorAll(".perk-choice").forEach((x) => x.classList.toggle("chosen", x === b));
        if (round.pick.minor && round.pick.major) lockPerks(round, grid);
      };
      row.append(b);
    });
    grid.append(row);
  });
  root.append(grid, el("div", { className: "vote-result" }));
  area.state = "picking";
  if (!quiet) sfx.open();
}
function lockPerks(round, grid) {
  const area = AREAS[round.kind];
  area.state = "revealed";
  const { pairs, you, m } = round;
  grid.classList.add("locked");
  grid.querySelectorAll("button").forEach((b) => { b.disabled = true; b.blur(); });
  const key = `${round.pick.minor}|${round.pick.major}`;
  const best = pairs[0], mine = pairs.find((x) => x.heroId === key);
  const grade = E.gradeRanked(pairs, key);
  const pts = POINTS[grade];
  const prevStreak = game.streak, prevBest = game.best;
  game.rounds++; game.score += pts;
  game.streak = SURVIVES(grade) ? game.streak + 1 : 0;
  game.best = Math.max(game.best, game.streak);
  game.runBest = Math.max(game.runBest || 0, game.streak);
  onGraded({ mode: "perkpick", grade });
  grid.querySelectorAll(".perk-choice").forEach((b) => {
    const isBest = b.dataset.name === (b.dataset.tier === "minor" ? best.a.perk.name : best.b.perk.name);
    b.classList.add(isBest ? "best" : "not-best");
    const sc = round.r[b.dataset.tier].find((x) => x.perk.name === b.dataset.name).score;
    b.append(el("span", { className: "vote-delta " + (isBest ? "up" : "down"), textContent: `${sc} pts` }));
  });
  const pairName = (x) => `${x.a.perk.name} + ${x.b.perk.name}`;
  const entry = { t: Date.now(), map: m.id, side: round.side, mode: "perkpick", pick: you, best: you, grade, pts, perks: pairName(mine), perksBest: pairName(best),
    allies: round.allies.filter((x) => x !== you), enemies: round.enemies };
  roundHistory.unshift(entry); roundHistory = roundHistory.slice(0, 25); store.set("history", roundHistory);
  game.log = [...(game.log || []), entry].slice(-60);
  const rankNo = pairs.indexOf(mine) + 1;
  const next = el("button", { className: "primary next-btn", textContent: "Next round" });
  next.onclick = () => goNext(round.kind);
  const sub = key === best.heroId ? `That's the best pair for ${E.hero[you].name} here.` : `Best was ${pairName(best)} (${best.score} vs your ${mine.score}).`;
  const verdict = el("div", { className: "panel verdict" + (grade === "S" ? "" : " shake") }, el("div", { className: "grade " + grade, textContent: grade }),
    el("div", {}, el("div", { className: "title", textContent: `${pairName(mine)}: #${rankNo} of 4 · +${pts} points` }), el("div", { className: "hint", textContent: sub })),
    el("div", { className: "next-wrap" }, next, el("div", { className: "kbd-hint", textContent: "or press Space" })));
  const why = perkBox(you, round.pctx, { title: `Why, for ${E.hero[you].name} on ${m.name}`, sub: "What each perk does, weighed against these two teams and this map." });
  $(area.root).querySelector(".vote-result").replaceChildren(verdict, el("div", { className: "panel perk-explain" }, why));
  renderHistory();
  sfx.grade(grade);
  renderBoard(["score", "rounds", "streak", "best"].filter((k) => k !== "best" || game.best !== prevBest));
  const picked = grid.querySelector(".perk-choice.chosen");
  if (pts && picked) floatText(picked, `+${pts}`);
  if (grade === "S") { const rr = verdict.getBoundingClientRect(); confetti(rr.left + 60, rr.top + 40, 160); }
  if (game.streak >= 3 && game.streak > prevStreak) setTimeout(sfx.streak, 350);
  verdict.scrollIntoView({ behavior: "smooth", block: "center" });
}

// ---------- best perks for the current comps (custom mode) ----------
function renderCustomPerks(ctx, role, ranked, mine) {
  const box = $("c-perks");
  const cur = custom.current && E.hero[custom.current]?.role === role ? custom.current : (mine[0] || ranked[0])?.heroId;
  if (!cur) return box.replaceChildren();
  const who = cur === custom.current ? "the hero you're on" : "your best pick";
  const pb = perkBox(cur, perkCtx(ctx), { title: `Best perks for ${E.hero[cur].name}`, sub: `For ${who}, against ${ctx.enemies.length ? ctx.enemies.length + " enemies set" : "no enemies yet"}${ctx.allies.length ? ` with ${ctx.allies.length} teammates` : ""} on ${E.map[ctx.mapId].name}.` });
  box.replaceChildren(pb || el("p", { className: "hint", textContent: "No perk data for this hero yet." }));
}

// ---------- swap advisor (custom mode) ----------
function renderSwap(ctx, role, ranked, mine) {
  const box = $("c-swap");
  box.innerHTML = "";
  const cur = custom.current && E.hero[custom.current]?.role === role ? custom.current : null;
  const pickBtn = el("button", { className: "slot swap-slot" }, portrait(cur), el("span", { className: "slot-name" + (cur ? "" : " empty"), textContent: cur ? E.hero[cur].name : "Pick the hero you're on" }));
  pickBtn.onclick = () => openPicker(role, cur, new Set(ctx.allies), (x) => { custom.current = x; saveCustom(); renderCustom(false); });
  box.append(el("div", { className: "swap-head" }, el("h3", {}, "Swap ", el("span", { textContent: "advisor" })), el("span", { className: "hint", textContent: "Mid-match? Tell me who you're playing." }), pickBtn));
  if (!cur) return;
  const now = E.scoreHero(cur, ctx);
  const target = (mine.length ? mine : ranked).find((r) => r.heroId !== cur) || ranked[0];
  const gain = Math.round((target.score - now.score) * 10) / 10;
  const worst = ctx.enemies.map((e) => ({ e, r: E.matchup(cur, e).rating })).sort((a, b) => a.r - b.r)[0];
  const lines = [];
  if (worst && worst.r <= -1.5) lines.push(`${E.hero[worst.e].name} is your biggest problem right now (${worst.r > 0 ? "+" : ""}${worst.r}).`);
  let verdict;
  if (gain >= 3) {
    verdict = el("div", { className: "swap-verdict go" }, el("b", { textContent: `Swap to ${E.hero[target.heroId].name}` }), el("span", { textContent: `+${gain} points better here` }));
    const byKey = Object.fromEntries(now.factors.map((f) => [f.key, f.points]));
    target.factors.filter((f) => f.points - (byKey[f.key] ?? 0) >= 1).sort((a, b) => (b.points - (byKey[b.key] ?? 0)) - (a.points - (byKey[a.key] ?? 0))).slice(0, 3)
      .forEach((f) => lines.push(f.headline ? f.headline + "." : f.text));
  } else {
    verdict = el("div", { className: "swap-verdict stay" }, el("b", { textContent: `Stay on ${E.hero[cur].name}` }),
      el("span", { textContent: gain > 0 ? `${E.hero[target.heroId].name} is only ${gain} points better, which isn't worth a swap` : "You're already on the best pick in your pool" }));
  }
  box.append(el("div", { className: "swap-body" }, verdict, el("ul", {}, lines.map((t) => el("li", { textContent: t })))));
}

// ---------- duo picks (custom mode) ----------
// Queuing with a friend? Pick their role, and this ranks pairs: a hero from your pool for you, any hero for
// them. A pair's score is both heroes' scores with each other on the team, so duo synergy counts twice.
function renderDuo(ctx, role, mine) {
  const box = $("c-duo");
  const youIndex = ROLE_SLOTS.indexOf(role);
  const duoRole = custom.duo && ROLE_SLOTS.some((r, i) => r === custom.duo && i !== youIndex) ? custom.duo : null;
  const tabs = el("div", { className: "role-tabs duo-tabs", role: "group", ariaLabel: "Your friend plays" }, [[null, "Off"], ["tank", "Tank"], ["damage", "Damage"], ["support", "Support"]]
    .filter(([r]) => !r || ROLE_SLOTS.some((x, i) => x === r && i !== youIndex))
    .map(([r, label]) => {
      const b = el("button", { className: duoRole === r ? "on" : "", textContent: label, ariaPressed: String(duoRole === r) });
      b.onclick = () => { sfx.click(); custom.duo = r; saveCustom(); renderCustom(false); };
      return b;
    }));
  box.replaceChildren(el("div", { className: "swap-head" }, el("h3", {}, "Duo ", el("span", { textContent: "picks" })),
    el("span", { className: "hint", textContent: "Queuing with a friend? Pick the role they play." }), tabs));
  if (!duoRole) return;
  // Your friend takes an empty slot of their role if there is one, else the first one.
  const slots = ROLE_SLOTS.map((r, i) => i).filter((i) => ROLE_SLOTS[i] === duoRole && i !== youIndex);
  const slot = slots.find((i) => !custom.allies[i]) ?? slots[0];
  const others = ROLE_SLOTS.map((_, i) => (i === youIndex || i === slot ? null : custom.allies[i])).filter(Boolean);
  const mineIds = mine.map((r) => r.heroId).filter((id) => !others.includes(id));
  const theirs = byRole(duoRole).map((h) => h.id).filter((id) => !others.includes(id));
  const pairs = [];
  for (const a of mineIds) for (const b of theirs) {
    if (a === b) continue;
    const sa = E.scoreHero(a, { ...ctx, allies: [...others, b] }).score, sb = E.scoreHero(b, { ...ctx, allies: [...others, a] }).score;
    pairs.push({ a, b, sa, sb, total: Math.round((sa + sb) * 10) / 10 });
  }
  pairs.sort((x, y) => y.total - x.total);
  const top = pairs.slice(0, 5);
  if (!top.length) { box.append(el("p", { className: "hint", textContent: "No heroes of your role in this pool." })); return; }
  box.append(el("p", { className: "hint duo-note", textContent: `You from "${$("c-pool").value || "All heroes"}", your friend from every ${ROLE_LABEL[duoRole].toLowerCase()}.${custom.allies[slot] ? ` The ${E.hero[custom.allies[slot]].name} in that slot is left out.` : ""}` }),
    el("ol", { className: "duo-list" }, top.map((p, i) => {
      const w = E.duo(p.a, p.b);
      const why = w != null ? E.duoReason(E.hero[p.a], E.hero[p.b], w) : "";
      return el("li", { className: "duo-row" + (i === 0 ? " top" : ""), style: `--i:${i}` },
        el("span", { className: "hd-rank", textContent: "#" + (i + 1) }),
        el("div", { className: "duo-pair" }, portrait(p.a), portrait(p.b)),
        el("div", { className: "duo-main" }, el("b", { textContent: `${E.hero[p.a].name} + ${E.hero[p.b].name}` }),
          el("span", { className: "hint", textContent: `You ${signed1(p.sa)} · friend ${signed1(p.sb)}${w != null ? ` · ${w}% win rate together` : ""}` }),
          why ? el("span", { className: "duo-why", textContent: why }) : null),
        el("span", { className: "duo-total", textContent: signed1(p.total) }));
    })));
}

// ---------- share a custom setup ----------
function setupToHash() {
  const enc = { m: custom.map, s: custom.side, r: custom.role, k: $("rank").value, a: ROLE_SLOTS.map((_, i) => custom.allies[i] || ""), e: ROLE_SLOTS.map((_, i) => custom.enemies[i] || "") };
  return "#setup-" + btoa(JSON.stringify(enc)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function loadSetupFromHash() {
  if (!location.hash.startsWith("#setup-")) return false;
  try {
    const b = location.hash.slice(7).replace(/-/g, "+").replace(/_/g, "/");
    const d = JSON.parse(atob(b + "===".slice((b.length + 3) % 4)));
    const ok = (id) => (E.hero[id] ? id : "");
    if (E.map[d.m]) custom.map = d.m;
    if (["attack", "defense"].includes(d.s)) custom.side = d.s;
    if (ROLE_LABEL[d.r]) custom.role = d.r;
    if (data.tiers.includes(d.k)) { $("rank").value = d.k; store.set("rank", d.k); }
    custom.allies = Object.fromEntries((d.a || []).map((id, i) => [i, ok(id)]));
    custom.enemies = Object.fromEntries((d.e || []).map((id, i) => [i, ok(id)]));
    saveCustom();
    mapSelect.value = custom.map; $("c-side").value = custom.side; $("c-role").value = custom.role;
    window.history.replaceState(null, "", location.pathname);
    return true;
  } catch { return false; }
}
// On phones this opens the share sheet (Messages, Discord...); elsewhere it copies the link.
const canShareSheet = !!navigator.share && matchMedia("(pointer: coarse)").matches;
if (canShareSheet) $("c-share").textContent = "Share this setup";
$("c-share").onclick = async () => {
  const url = location.origin + location.pathname + setupToHash();
  const btn = $("c-share");
  const m = E.map[mapSelect.value];
  if (canShareSheet) { try { await navigator.share({ title: "Pickwise setup", text: `What should I play on ${m.name}?`, url }); return; } catch (e) { if (e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(url); btn.textContent = "Link copied!"; sfx.select(); }
  catch { btn.textContent = "Copy failed, link is in the address bar"; location.hash = setupToHash(); }
  setTimeout(() => (btn.textContent = canShareSheet ? "Share this setup" : "Copy link to this setup"), 2500);
};

// ---------- pool report ----------
const STYLE_LABEL = { poke: "Poke", rush: "Rush (brawl)", dive: "Dive" };
function renderReport(calm = false) {
  const poolName = $("r-pool").value || activePool;
  const ids = pools[poolName] || [];
  let role = $("r-role").value;
  const body = $("r-body");
  body.innerHTML = "";
  body.classList.toggle("calm", calm); // skip the entrance animations when re-rendering after an edit
  const rep = analyzePool(E, data, ids, role, $("rank").value, { priority: priorityOf(poolName) });
  body.append(poolEditor(poolName, role));
  if (rep.empty) {
    body.append(el("div", { className: "panel empty-report" }, el("h3", { textContent: `No ${ROLE_LABEL[role].toLowerCase()} heroes in "${poolName}"` }),
      el("p", { className: "hint", textContent: "Add some with \"Edit this pool\" above, or pick another role." })));
    return;
  }
  const max = Math.max(...Object.values(rep.style), 1);
  // Summary
  body.append(el("div", { className: "panel report-summary" },
    el("div", { className: "sum-pool-wrap" },
      el("div", { className: "sum-pool" }, rep.pool.map((id, i) => {
        const star = rep.priority.includes(id);
        const b = el("button", { className: "mini pool-icon remove" + (star ? " prio" : ""), style: `--i:${i}`,
          title: `${star ? "Priority hero. " : ""}Click to remove ${E.hero[id].name}, double-click to ${star ? "unmark" : "mark"} as priority`, ariaLabel: `${E.hero[id].name}${star ? ", priority" : ""}` }, portrait(id), E.hero[id].name);
        onSingleOrDouble(b, () => editReportPool(poolName, id, false), () => togglePriority(poolName, id));
        return b;
      })),
      el("p", { className: "hint sum-help", textContent: "Click a hero to remove them. Double-click (or double-tap) to mark a priority hero ★: ban suggestions protect them first." })),
    el("div", { className: "sum-stats" },
      stat(`${rep.coverage}/30`, "maps covered well"),
      stat(String(rep.threatCount), "enemy heroes with no good answer"),
      el("div", { className: "style-bars" }, Object.entries(rep.style).map(([k, v]) =>
        el("div", { className: "sbar" }, el("span", { textContent: STYLE_LABEL[k] }), el("div", { className: "meter" }, el("i", { style: `width:${v}%` })), el("b", { textContent: v }))))),
  ));
  // Suggestions
  body.append(el("h2", { className: "rep-h" }, "Best hero ", el("span", { textContent: "to add" })));
  if (!rep.suggestions.length) body.append(el("p", { className: "hint", textContent: "Your pool already has every hero in this role." }));
  body.append(el("div", { className: "sugg-grid" }, rep.suggestions.map((s, i) => {
    const reasons = [];
    if (s.covers.length) reasons.push(`Answers ${s.covers.map((c) => `${E.hero[c.id].name} (${c.r > 0 ? "+" : ""}${c.r})`).join(", ")}, which your pool struggles into.`);
    if (s.mapsImproved.length) reasons.push(`Better on ${s.mapsImproved.map((m) => E.map[m.mapId].name).join(", ")}.`);
    if (s.styleFill.length) reasons.push(`Adds ${s.styleFill.map((x) => STYLE_LABEL[x.k].toLowerCase()).join(" and ")} your pool is missing.`);
    if (!reasons.length) reasons.push("A small all-round upgrade.");
    const add = el("button", { className: "pool-icon add", title: `Add ${E.hero[s.id].name} to "${poolName}"`, ariaLabel: `Add ${E.hero[s.id].name} to your pool` }, portrait(s.id));
    add.onclick = () => editReportPool(poolName, s.id, true);
    return el("div", { className: "panel sugg" + (i === 0 ? " top" : ""), style: `--i:${i}` },
      el("div", { className: "sugg-head" }, add, el("div", {}, el("b", { textContent: E.hero[s.id].name }), el("span", { className: "hint", textContent: (i === 0 ? "Top pick" : `Option ${i + 1}`) + " · click the icon to add" }))),
      el("ul", {}, reasons.map((t) => el("li", { textContent: t }))));
  })));
  // Threats + bans
  body.append(el("div", { className: "two-col" },
    el("div", {}, el("h2", { className: "rep-h" }, "Heroes your pool ", el("span", { textContent: "struggles into" })),
      rep.threats.length ? el("div", { className: "panel list" }, rep.threats.map((t, i) => el("div", { className: "list-row", style: `--i:${i}` }, portrait(t.id),
        el("div", { className: "lr-main" }, el("b", { textContent: E.hero[t.id].name }), el("span", { textContent: `Your best answer: ${E.hero[t.best].name} (${t.rating > 0 ? "+" : ""}${t.rating}) · picked ${t.pick}%` })))))
        : el("p", { className: "hint", textContent: "Nothing hard counters your whole pool. Nice!" })),
    el("div", {}, el("h2", { className: "rep-h" }, "Who to ", el("span", { textContent: "ban" })),
      rep.bans.length ? el("div", { className: "panel list" }, rep.bans.map((b, i) => el("div", { className: "list-row", style: `--i:${i}` }, el("div", { className: "ban-n", textContent: i + 1 }), portrait(b.id),
        el("div", { className: "lr-main" }, el("b", { textContent: E.hero[b.id].name }),
          b.protects.length ? el("span", { className: "protects", textContent: `★ Protects ${b.protects.map((x) => `${E.hero[x.id].name} (${signed1(x.r)})`).join(", ")}` }) : null,
          el("span", { textContent: `Beats ${b.beaten} of your ${b.of} · picked ${b.pick}% · banned ${b.banRate}%` })))))
        : el("p", { className: "hint", textContent: "No ban stands out for this pool." }))));
  // Map coverage
  body.append(el("h2", { className: "rep-h" }, "Map ", el("span", { textContent: "coverage" })));
  body.append(el("div", { className: "mode-grades" }, rep.modes.map((m, i) => el("div", { className: "panel mode-tile", style: `--i:${i}` }, el("div", { className: "grade " + m.grade, textContent: m.grade }), el("b", { textContent: m.mode })))));
  body.append(el("div", { className: "map-tiles" }, rep.maps.map((m, i) => {
    const img = mapImages[m.mapId]?.[0];
    const tile = el("div", { className: "panel map-tile", style: `--i:${i}`, title: m.gap > 0.5 ? `Best overall: ${E.hero[m.top].name} (+${Math.round(m.gap * 10) / 10})` : "Your pool has the best pick here" },
      img ? artImg(img, { className: "mt-img", src: sized(img, 640), loading: "lazy" }) : null,
      el("div", { className: "mt-body" }, el("div", { className: "grade " + m.grade, textContent: m.grade }),
        el("div", { className: "mt-text" }, el("b", { textContent: E.map[m.mapId].name }), el("span", { textContent: `Play ${E.hero[m.best].name}` + (m.gap > 1 ? ` · ${E.hero[m.top].name} is better` : "") }))));
    return tile;
  })));
}
// Priority heroes per pool: double-click a hero in the report to star them.
const priorityOf = (poolName) => (store.get("poolPriority", {})[poolName] || []).filter((id) => (pools[poolName] || []).includes(id));
function togglePriority(poolName, id) {
  const all = store.get("poolPriority", {}), set = new Set(all[poolName] || []);
  set.has(id) ? set.delete(id) : set.add(id);
  all[poolName] = [...set]; store.set("poolPriority", all);
  sfx.select();
  const y = scrollY; renderReport(true); scrollTo({ top: y });
}
// One click and a double click (or double tap) do different things, so wait briefly before acting on one click.
function onSingleOrDouble(node, single, double, wait = 280) {
  let timer = null;
  node.addEventListener("click", (e) => {
    e.preventDefault();
    if (timer) { clearTimeout(timer); timer = null; double(); return; }
    timer = setTimeout(() => { timer = null; single(); }, wait);
  });
  node.addEventListener("dblclick", (e) => e.preventDefault());
}
// Add or remove one hero from the report's pool (same storage as My pools) and re-render in place.
function editReportPool(poolName, id, add) {
  const set = new Set(pools[poolName] || []);
  add ? set.add(id) : set.delete(id);
  pools[poolName] = [...set];
  add ? sfx.select() : sfx.click();
  savePools(); renderPoolGrid(); renderCustom(false);
  const y = scrollY; renderReport(true); scrollTo({ top: y });
}
// Add or remove heroes from the report's pool without leaving the tab (same storage as My pools).
let poolEditOpen = false;
function poolEditor(poolName, role) {
  const set = new Set(pools[poolName] || []);
  const list = byRole(role);
  const count = list.filter((h) => set.has(h.id)).length;
  const box = el("details", { className: "panel pool-edit", open: poolEditOpen },
    el("summary", {}, el("b", { textContent: `Edit "${poolName}"` }), el("span", { className: "hint", textContent: ` · ${count} of ${list.length} ${ROLE_LABEL[role].toLowerCase()} heroes. Click to add or remove; the report updates right away.` })));
  box.addEventListener("toggle", () => { poolEditOpen = box.open; });
  const grid = el("div", { className: "pool-edit-grid" });
  for (const h of list) {
    const b = el("button", { className: "pool-hero" + (set.has(h.id) ? " on" : ""), title: set.has(h.id) ? `Remove ${h.name}` : `Add ${h.name}` }, portrait(h.id), h.name);
    b.onclick = () => {
      set.has(h.id) ? (set.delete(h.id), sfx.click()) : (set.add(h.id), sfx.select());
      pools[poolName] = [...set];
      savePools(); renderPoolGrid(); renderCustom(false);
      const y = scrollY;
      renderReport(true);
      scrollTo({ top: y });
    };
    grid.append(b);
  }
  box.append(grid);
  return box;
}
function stat(big, label) { return el("div", { className: "stat" }, el("b", { textContent: big }), el("span", { textContent: label })); }
function refreshReportControls() {
  const sel = $("r-pool");
  refreshPoolSelects();
  if (!$("r-role").dataset.set) {
    const ids = pools[sel.value] || [];
    const counts = ["tank", "damage", "support"].map((r) => [r, ids.filter((id) => E.hero[id]?.role === r).length]).sort((a, b) => b[1] - a[1]);
    $("r-role").value = store.get("rRole", counts[0][0]);
  }
}
$("r-pool").onchange = () => { sfx.click(); setActivePool($("r-pool").value); renderReport(); };
$("r-role").onchange = () => { $("r-role").dataset.set = 1; store.set("rRole", $("r-role").value); renderReport(); };
document.querySelector('[data-tab="report"]').addEventListener("click", () => { refreshReportControls(); renderReport(); });
$("rank").addEventListener("change", () => { if ($("tab-report").classList.contains("active")) renderReport(); });

// ---------- hero pages ----------
const TIER_SHORT = { All: "All", Bronze: "Br", Silver: "Si", Gold: "Go", Platinum: "Pl", Emerald: "Em", Diamond: "Di", Master: "Ma", Grandmaster: "GM" };
function openModal(content, cls = "", onClose = null) {
  const close = trackSheet(() => { modal.classList.add("closing"); setTimeout(() => modal.remove(), 180); removeEventListener("keydown", onKey); onClose?.(); });
  const onKey = (e) => e.key === "Escape" && close();
  addEventListener("keydown", onKey);
  const x = el("button", { className: "icon-btn sheet-x", ariaLabel: "Close", textContent: "✕" });
  x.onclick = close;
  const modal = el("div", { className: "modal" }, el("div", { className: "panel sheet " + cls }, x, content));
  modal.onclick = (e) => { if (e.target === modal) close(); }; // an on-handler returning false would cancel clicks inside (checkboxes, forms)
  document.body.append(modal);
  dialogA11y(modal);
  sfx.open();
  return close;
}
function heroFacts(id) {
  const all = data.stats.byTier.All[id];
  const maps = data.maps.map((m) => ({ m, d: (data.stats.byMap[m.id]?.[id]?.win ?? all.win) - all.win })).sort((a, b) => b.d - a.d);
  const ups = heroes.filter((h) => h.id !== id).map((h) => ({ id: h.id, ...E.matchup(id, h.id) }));
  const beats = ups.filter((u) => u.rating > 0).sort((a, b) => b.rating - a.rating).slice(0, 5);
  const loses = ups.filter((u) => u.rating < 0).sort((a, b) => a.rating - b.rating).slice(0, 5);
  return { all, best: maps.slice(0, 3), worst: maps.slice(-3).reverse(), beats, loses, duos: data.synergies[id] || [] };
}
function openHeroSheet(id) {
  const h = E.hero[id];
  const rank = $("rank").value;
  const st = data.stats.byTier[rank]?.[id] || data.stats.byTier.All[id];
  const f = heroFacts(id);
  const signed = (x) => (x > 0 ? "+" : "") + Math.round(x * 10) / 10;
  const heroLine = (hid, right, sub) => el("button", { className: "list-row link-row", onclick: () => { close(); setTimeout(() => openHeroSheet(hid), 200); } },
    portrait(hid), el("div", { className: "lr-main" }, el("b", { textContent: E.hero[hid].name }), sub ? el("span", { textContent: sub }) : null), el("div", { className: "lr-right", textContent: right }));
  const tiers = data.tiers.filter((t) => t !== "All");
  const wins = tiers.map((t) => data.stats.byTier[t]?.[id]?.win ?? 50);
  const lo = Math.min(44, ...wins), hi = Math.max(56, ...wins);
  const compareBtn = el("button", { className: "primary", textContent: "Compare with another hero" });
  compareBtn.onclick = () => { close(); compareState.a = id; store.set("compare", compareState); document.querySelector('[data-tab="heroes"]').click(); renderCompare(); };
  const htp = el("div", { className: "hs-box hs-wide" }, el("p", { className: "hint", textContent: "Loading how to play..." }));
  fillHowToPlay(htp, id);
  const h2h = el("div", { className: "hs-box hs-wide h2h" });
  fillHeadToHead(h2h, id, f.loses[0]?.id || f.beats[0]?.id);
  const content = el("div", { className: "hero-sheet" },
    el("div", { className: "hs-head", style: `--hc:${h.color}` }, portrait(id),
      el("div", {}, el("h2", { textContent: h.name }), el("div", { className: "tags" }, el("span", { className: "tag", textContent: ROLE_LABEL[h.role] }), el("span", { className: "tag", textContent: h.subrole[0].toUpperCase() + h.subrole.slice(1) }))),
      el("div", { className: "hs-stats" }, stat(st.win + "%", `win rate (${rank === "All" ? "all ranks" : rank})`), stat(st.pick + "%", "pick rate"), stat(st.ban + "%", "ban rate"))),
    el("div", { className: "hs-grid" },
      el("div", { className: "hs-box" }, el("h3", { textContent: "Win rate by rank" }),
        el("div", { className: "rank-bars" }, tiers.map((t, i) => {
          const w = wins[i];
          return el("div", { className: "rb" + (t === rank ? " cur" : ""), title: `${t}: ${w}%` },
            el("div", { className: "rb-track" }, el("i", { className: w >= 50 ? "up" : "down", style: `height:${Math.max(4, ((w - lo) / (hi - lo)) * 100)}%; --i:${i}` }), el("span", { className: "rb-50", style: `bottom:${((50 - lo) / (hi - lo)) * 100}%` })),
            el("b", { textContent: w }), el("small", { textContent: TIER_SHORT[t] }));
        })),
        el("p", { className: "hint", textContent: "The dashed line is 50%." })),
      el("div", { className: "hs-box" }, el("h3", { textContent: "Play style" }),
        el("div", { className: "style-bars" }, Object.entries(h.style || {}).map(([k, v]) =>
          el("div", { className: "sbar" }, el("span", { textContent: STYLE_LABEL[k] }), el("div", { className: "meter" }, el("i", { style: `width:${v}%` })), el("b", { textContent: v })))),
        el("h3", { textContent: "Best maps" }), el("div", { className: "chips" }, f.best.map((x) => el("span", { className: "chip good", textContent: `${x.m.name} ${signed(x.d)}` }))),
        el("h3", { textContent: "Worst maps" }), el("div", { className: "chips" }, f.worst.map((x) => el("span", { className: "chip bad", textContent: `${x.m.name} ${signed(x.d)}` })))),
      el("div", { className: "hs-box" }, el("h3", { textContent: "Strong into" }), f.beats.map((u) => heroLine(u.id, signed(u.rating), u.label ? LABEL_SHORT[u.label] : null))),
      el("div", { className: "hs-box" }, el("h3", { textContent: "Struggles into" }), f.loses.map((u) => heroLine(u.id, signed(u.rating), u.label ? LABEL_SHORT[u.label] : null))),
      el("div", { className: "hs-box" }, el("h3", { textContent: "Best duo partners" }), f.duos.length ? f.duos.map(([d, w]) => heroLine(d, w + "%", "win rate together")) : el("p", { className: "hint", textContent: "No standout duo partners." })),
      htp, h2h),
    el("div", { className: "row hs-actions" }, compareBtn));
  const close = openModal(content, "wide");
}
// Head-to-head: who wins between this hero and one opponent, and why, from both kits.
async function fillHeadToHead(box, id, vsId) {
  const h = E.hero[id];
  const f = heroFacts(id);
  const sel = el("select", { ariaLabel: "Opponent" });
  for (const role of ["tank", "damage", "support"]) {
    const grp = el("optgroup", { label: ROLE_LABEL[role] });
    for (const o of byRole(role)) if (o.id !== id) grp.append(el("option", { value: o.id, textContent: o.name }));
    sel.append(grp);
  }
  sel.value = vsId || heroes.find((x) => x.id !== id).id;
  const quick = el("div", { className: "h2h-quick" });
  const detail = el("div", { className: "h2h-detail" });
  const chip = (u, cls) => {
    const b = el("button", { className: "h2h-chip " + cls, title: `${h.name} vs ${E.hero[u.id].name}` }, portrait(u.id), el("span", { textContent: E.hero[u.id].name }));
    b.dataset.id = u.id;
    b.onclick = () => { sel.value = u.id; sfx.click(); show(); };
    return b;
  };
  if (f.loses.length) quick.append(el("div", { className: "h2h-group" }, el("small", { className: "kit-label", textContent: "Loses to" }), ...f.loses.slice(0, 4).map((u) => chip(u, "bad"))));
  if (f.beats.length) quick.append(el("div", { className: "h2h-group" }, el("small", { className: "kit-label", textContent: "Beats" }), ...f.beats.slice(0, 4).map((u) => chip(u, "good"))));
  box.append(el("h3", { textContent: "Head-to-head" }),
    el("p", { className: "hint", textContent: `Pick an opponent to see who wins and why, based on both heroes' abilities and play styles.` }),
    el("div", { className: "h2h-pick" }, el("label", {}, `${h.name} vs`, sel)), quick, detail);
  enhanceSelect(sel, { onOpen: () => sfx.click() });
  sel.addEventListener("change", () => show());
  async function show() {
    const oid = sel.value, o = E.hero[oid];
    quick.querySelectorAll(".h2h-chip").forEach((b) => b.classList.toggle("on", b.dataset.id === oid));
    const token = (detail.dataset.token = oid);
    const card = await h2hCard(id, oid);
    if (detail.dataset.token !== token) return;
    detail.replaceChildren(card);
  }
  show();
}
// Who wins between two heroes, why, and how the loser can fight back (hero page and Compare).
async function h2hCard(id, oid) {
  const h = E.hero[id], o = E.hero[oid];
  const [ka, kb, tip] = await Promise.all([kitOf(id), kitOf(oid), wikiTip(id, oid, "vs")]);
  const m = E.matchup(id, oid);
  const r = m.rating;
  const res = headToHead(h, o, ka, kb, r, r >= 1 ? E.matchupWhy(h, o) : r <= -1 ? E.matchupWhy(o, h) : "");
  const W = res.winner, L = res.loser;
  const verdict = res.even ? "Even matchup" : `${W.name} wins`;
  const why = [...res.why, ...(res.styleWhy && !(res.why.some((t) => /big target/.test(t)) && /big targets/.test(res.styleWhy)) ? [res.styleWhy.replace(/^Likely because /, "").replace(/^./, (c) => c.toUpperCase())] : [])];
  return el("div", { className: "panel h2h-card " + (res.even ? "even" : W.id === id ? "good" : "bad") },
    el("div", { className: "h2h-head" },
      el("div", { className: "h2h-side" + (W.id === id && !res.even ? " win" : "") }, portrait(id), el("b", { textContent: h.name })),
      el("div", { className: "h2h-mid" }, el("b", { textContent: verdict }),
        el("small", { textContent: `${r > 0 ? "+" : ""}${r} for ${h.name}${m.label ? " · " + (LABEL_SHORT[m.label] || m.label).toLowerCase() : ""}` })),
      el("div", { className: "h2h-side" + (W.id === oid && !res.even ? " win" : "") }, portrait(oid), el("b", { textContent: o.name }))),
    m.disputed ? el("p", { className: "h2h-disputed" }, el("b", { textContent: "Sources disagree. " }),
      `Player stats favor ${m.disputed.stats > 0 ? h.name : o.name} (${signed1(Math.abs(m.disputed.stats))}), but the Overwatch Wiki rates this a ${Math.abs(m.disputed.wiki) >= 5 ? "very " : ""}${m.disputed.wiki > 0 ? "strong" : "weak"} matchup for ${h.name}. The rating above averages the two.`) : null,
    el("div", { className: "h2h-cols" },
      el("div", {}, el("h4", { textContent: res.even ? "Why it's close" : `Why ${W.name} wins` }),
        why.length ? el("ul", { className: "htp" }, why.map((t) => el("li", {}, ...rich(t))))
          : el("p", { className: "hint", textContent: res.even ? "Neither kit has a clear answer to the other, so it comes down to aim, positioning and cooldowns." : `The stats favor ${W.name}, but neither kit has one clear trick. It's more about range, health and damage.` })),
      el("div", {}, el("h4", { textContent: res.even ? "What decides it" : `How ${L.name} can fight back` }),
        el("ul", { className: "htp" }, res.fightBack.map((t) => el("li", {}, ...rich(t))),
          el("li", { textContent: res.even ? "Whoever uses their escape or defensive cooldown first usually loses the duel." : `Don't take this fight alone. Fight ${W.name} next to your team, or let a teammate who counters them take it.` })))),
    tip ? el("div", { className: "h2h-wiki" }, tip.other ? el("p", { className: "tip-from", textContent: `From ${o.name}'s wiki page, so "you" means ${o.name}:` }) : el("p", { className: "tip-from", textContent: "From the Overwatch Wiki:" }), tipBlock(tip.text, "More from the wiki")) : null);
}
const LABEL_SHORT = { "Wins the 1v1": "Wins the 1v1", "Team pressure": "Team pressure", "Mixed threat": "Duels and teamfights" };

// ---------- heroes tab: browser + compare ----------
const compareState = Object.assign({ a: "vendetta", b: "sojourn", useSetup: false, map: null, side: "attack" }, store.get("compare", {}));
function compareSlot(key) {
  const id = compareState[key];
  const b = el("button", { className: "slot cmp-slot" }, portrait(id), el("span", { className: "slot-name" + (id ? "" : " empty"), textContent: id ? E.hero[id].name : "Pick a hero" }));
  b.onclick = () => {
    const other = compareState[key === "a" ? "b" : "a"];
    const role = id ? E.hero[id].role : other ? E.hero[other].role : "damage";
    openRolePicker(role, id, (x) => { compareState[key] = x; store.set("compare", compareState); renderCompare(); });
  };
  return b;
}
function openRolePicker(role, current, onPick) {
  // Picker with role tabs, for picking any hero.
  let r = role;
  const grid = el("div", { className: "picker-grid" });
  const tabs = el("div", { className: "role-tabs" });
  const draw = () => {
    tabs.innerHTML = "";
    for (const rr of ["tank", "damage", "support"]) {
      const t = el("button", { className: rr === r ? "on" : "", textContent: ROLE_LABEL[rr] });
      t.onclick = () => { r = rr; sfx.click(); draw(); };
      tabs.append(t);
    }
    grid.innerHTML = "";
    byRole(r).forEach((h, i) => {
      const b = el("button", { className: h.id === current ? "current" : "", style: `--i:${i}` }, portrait(h.id), h.name);
      b.onclick = () => { sfx.select(); onPick(h.id); close(); };
      grid.append(b);
    });
  };
  const close = openModal(el("div", {}, el("div", { className: "sheet-head" }, el("h3", { textContent: "Choose a hero" }), tabs), grid));
  draw();
}
function renderCompare() {
  const box = $("h-compare");
  box.innerHTML = "";
  const { a, b, useSetup } = compareState;
  if (!E.map[compareState.map]) compareState.map = mapSelect.value;
  const m = E.map[compareState.map];
  const sided = SIDED.has(m.mode);
  const setupCtx = customCtx();
  const ctx = { rank: $("rank").value, mapId: m.id, side: sided ? compareState.side : null,
    allies: useSetup ? setupCtx.allies : [], enemies: useSetup ? setupCtx.enemies : [] };
  const save = () => { store.set("compare", compareState); renderCompare(); };
  // Map, side and rank controls for the comparison.
  const mapSel = el("select", {});
  for (const mode of data.modes) mapSel.append(el("optgroup", { label: mode }, data.maps.filter((x) => x.mode === mode).map((x) => el("option", { value: x.id, textContent: x.name }))));
  mapSel.value = m.id;
  mapSel.onchange = () => { compareState.map = mapSel.value; save(); };
  const sideSel = el("select", {}, el("option", { value: "attack", textContent: "Attack" }), el("option", { value: "defense", textContent: "Defense" }));
  sideSel.value = compareState.side; sideSel.disabled = !sided;
  sideSel.onchange = () => { compareState.side = sideSel.value; save(); };
  const rankSel = el("select", {}, [...$("rank").options].map((o) => el("option", { value: o.value, textContent: o.textContent })));
  rankSel.value = $("rank").value;
  rankSel.onchange = () => { $("rank").value = rankSel.value; $("rank").dispatchEvent(new Event("change")); };
  const toggle = el("label", { className: "check" }, el("input", { type: "checkbox", checked: useSetup }), "Include the teams from my Custom setup");
  toggle.firstChild.onchange = (e) => { compareState.useSetup = e.target.checked; save(); };
  const ctrls = el("div", { className: "row cmp-ctx" },
    el("label", {}, "Map", mapSel), el("label", {}, "Side", sideSel), el("label", {}, "Rank", rankSel), toggle,
    el("span", { className: "hint", textContent: `${m.mode}${sided ? "" : " (no attack or defense side)"}${useSetup ? ` · ${ctx.allies.length} teammates and ${ctx.enemies.length} enemies from Custom` : " · no teams, so it compares rank, map and side only"}` }));
  box.append(el("div", { className: "cmp-head" }, compareSlot("a"), el("div", { className: "vs", textContent: "vs" }), compareSlot("b")), ctrls);
  [mapSel, sideSel, rankSel].forEach((s) => enhanceSelect(s, { onOpen: () => sfx.click() }));
  if (!a || !b) return;
  const A = E.scoreHero(a, ctx), B = E.scoreHero(b, ctx);
  const keys = [...new Set([...A.factors, ...B.factors].map((f) => f.key))];
  const fa = Object.fromEntries(A.factors.map((f) => [f.key, f])), fb = Object.fromEntries(B.factors.map((f) => [f.key, f]));
  const h2h = E.matchup(a, b);
  const winner = A.score === B.score ? null : A.score > B.score ? a : b;
  box.append(el("div", { className: "cmp-verdict" },
    el("div", { className: "cmp-score" + (winner === a ? " win" : "") }, el("b", { textContent: (A.score > 0 ? "+" : "") + A.score }), E.hero[a].name),
    el("div", { className: "cmp-mid" }, el("b", { textContent: winner ? `${E.hero[winner].name} is the better pick here` : "Dead even" }),
      el("span", { className: "hint", textContent: `Head to head: ${h2h.rating === 0 ? "even" : (h2h.rating > 0 ? E.hero[a].name : E.hero[b].name) + " wins " + (h2h.rating > 0 ? "+" : "") + Math.abs(h2h.rating)}` })),
    el("div", { className: "cmp-score" + (winner === b ? " win" : "") }, el("b", { textContent: (B.score > 0 ? "+" : "") + B.score }), E.hero[b].name)));
  box.append(el("div", { className: "cmp-rows" }, keys.map((k, i) => {
    const pa = fa[k]?.points ?? 0, pb = fb[k]?.points ?? 0;
    return el("div", { className: "cmp-row", style: `--i:${i}` },
      el("div", { className: "cmp-cell" + (pa > pb ? " lead" : ""), title: E.hero[a].name }, el("b", { textContent: (pa > 0 ? "+" : "") + pa }), (fa[k] ? factorBody(fa[k]) : el("span", { className: "hint", textContent: "No effect." }))),
      el("div", { className: "cmp-key", textContent: FACTOR_LABEL[k] }),
      el("div", { className: "cmp-cell" + (pb > pa ? " lead" : ""), title: E.hero[b].name }, el("b", { textContent: (pb > 0 ? "+" : "") + pb }), (fb[k] ? factorBody(fb[k]) : el("span", { className: "hint", textContent: "No effect." }))));
  })));
  // How to play against each other, the map verdict for each, and (with Custom teams) each enemy matchup.
  const token = (box.dataset.token = `${a}|${b}|${m.id}|${ctx.side}|${ctx.rank}|${useSetup}`);
  const more = el("div", { className: "cmp-more" });
  box.append(more);
  Promise.all([h2hCard(a, b), compareMap(a, b, m, fa.map?.points ?? 0, fb.map?.points ?? 0), useSetup && ctx.enemies.length ? compareEnemies(a, b, ctx.enemies) : null]).then(([card, mapBox, foes]) => {
    if (box.dataset.token !== token) return;
    more.append(el("h3", { className: "cmp-h" }, "How to play ", el("span", { textContent: "against each other" })), card, mapBox, foes, comparePerks(a, b, ctx));
  });
}
// Best perk for each side of the matchup: the other hero (plus the Custom enemies if included) and the map.
function comparePerks(a, b, ctx) {
  const foes = (x, y) => [...new Set([y, ...ctx.enemies.filter((e) => e !== x)])];
  const pa = perkBox(a, perkCtx({ ...ctx, enemies: foes(a, b) }), { title: `${E.hero[a].name} vs ${E.hero[b].name}`, sub: `on ${E.map[ctx.mapId].name}`, compact: true });
  const pb = perkBox(b, perkCtx({ ...ctx, enemies: foes(b, a) }), { title: `${E.hero[b].name} vs ${E.hero[a].name}`, sub: `on ${E.map[ctx.mapId].name}`, compact: true });
  if (!pa && !pb) return null;
  return el("div", {}, el("h3", { className: "cmp-h" }, "Best perks for ", el("span", { textContent: "this matchup" })), el("div", { className: "cmp-perks" }, pa, pb));
}
// Why each hero is better or worse on this map: their map win rate vs their average, then map tips.
async function compareMap(a, b, m, pa, pb) {
  const all = data.stats.byTier.All;
  const col = async (id, pts, other, otherPts) => {
    const h = E.hero[id], kit = await kitOf(id);
    const win = data.stats.byMap[m.id]?.[id]?.win, avg = all[id]?.win;
    const d = win != null && avg != null ? Math.round((win - avg) * 10) / 10 : null;
    const verdict = d == null ? "No map data" : d >= 1 ? `Better on ${m.name}` : d <= -1 ? `Worse on ${m.name}` : `Average on ${m.name}`;
    const cls = d == null ? "" : d >= 1 ? "good" : d <= -1 ? "bad" : "";
    const vs = pts === otherPts ? `The map helps ${h.name} and ${E.hero[other].name} about the same.`
      : pts > otherPts ? `**${m.name} suits ${h.name} more** than ${E.hero[other].name} (${signed1(pts - otherPts)} map points).`
      : `**${m.name} suits ${E.hero[other].name} more** (${signed1(otherPts - pts)} map points for them).`;
    const statLine = d == null ? null : `**${win}%** win rate on ${m.name} vs **${avg}%** on all maps (${signed1(d)}).`;
    const tips = [vs, ...mapTips(h, m, kit, statLine, CONTROL_POINTS[m.id]).slice(0, 4)];
    return el("div", { className: "panel cmp-map-col " + cls },
      el("div", { className: "cmp-map-head" }, portrait(id), el("div", {}, el("b", { textContent: h.name }), el("span", { className: "cmp-map-verdict " + cls, textContent: verdict + (d != null ? ` (${signed1(d)}%)` : "") }))),
      el("ul", { className: "htp" }, tips.map((t) => el("li", {}, ...rich(t)))));
  };
  const [ca, cb] = await Promise.all([col(a, pa, b, pb), col(b, pb, a, pa)]);
  return el("div", {}, el("h3", { className: "cmp-h" }, "On ", el("span", { textContent: m.name })),
    el("p", { className: "hint", textContent: "Map win rates are for all ranks. Green means the hero wins more here than on an average map." }),
    el("div", { className: "cmp-map" }, ca, cb));
}
// With Custom teams: how each hero should play into each enemy.
async function compareEnemies(a, b, enemies) {
  const line = async (id, eid) => {
    const r = E.matchup(id, eid).rating;
    const [k1, k2] = await Promise.all([kitOf(id), kitOf(eid)]);
    const res = headToHead(E.hero[id], E.hero[eid], k1, k2, r, "");
    const tip = res.even ? "Even: play it straight and win the cooldown trade."
      : res.winner.id === id ? (res.why[0] || `You have the edge. Take this fight.`)
      : (res.fightBack[0] || `Avoid fighting ${E.hero[eid].name} alone; fight next to your team.`);
    return el("div", { className: "cmp-cell cmp-foe-cell " + (r >= 1 ? "good" : r <= -1 ? "bad" : ""), title: E.hero[id].name }, el("b", { textContent: signed1(r) }), el("span", {}, ...rich(tip)));
  };
  const rows = await Promise.all(enemies.map(async (eid, i) => el("div", { className: "cmp-row cmp-foe", style: `--i:${i}` },
    await line(a, eid), el("div", { className: "cmp-key" }, portrait(eid), "vs " + E.hero[eid].name), await line(b, eid))));
  return el("div", {}, el("h3", { className: "cmp-h" }, "Against your ", el("span", { textContent: "Custom enemies" })),
    el("p", { className: "hint", textContent: `Left: ${E.hero[a].name}. Right: ${E.hero[b].name}. Green means they win that matchup, and the line says how to play it.` }),
    el("div", { className: "cmp-rows" }, rows));
}
let browseRole = "all";
function renderBrowser() {
  const grid = $("h-grid");
  const q = $("h-search").value.trim().toLowerCase();
  grid.innerHTML = "";
  const tier = data.stats.byTier[$("rank").value] || data.stats.byTier.All;
  const win = (h) => tier[h.id]?.win ?? -1;
  const sort = $("h-sort").value;
  const order = sort === "win-desc" ? (x, y) => win(y) - win(x) || x.name.localeCompare(y.name)
    : sort === "win-asc" ? (x, y) => (win(x) < 0) - (win(y) < 0) || win(x) - win(y) || x.name.localeCompare(y.name)
    : (x, y) => x.name.localeCompare(y.name);
  heroes.filter((h) => (browseRole === "all" || h.role === browseRole) && (!q || h.name.toLowerCase().includes(q)))
    .sort(order)
    .forEach((h, i) => {
      const w = tier[h.id]?.win;
      const b = el("button", { className: "browse-hero", style: `--i:${Math.min(i, 30)}` }, portrait(h.id), el("b", { textContent: h.name }), el("span", { className: w >= 50 ? "up" : "down", textContent: w != null ? w + "%" : "no data" }));
      b.onclick = () => openHeroSheet(h.id);
      grid.append(b);
    });
}
document.querySelectorAll("#h-roles button").forEach((b) => (b.onclick = () => {
  document.querySelectorAll("#h-roles button").forEach((x) => x.classList.toggle("on", x === b));
  browseRole = b.dataset.role; sfx.click(); renderBrowser();
}));
$("h-search").oninput = renderBrowser;
$("h-sort").value = store.get("hSort", "az");
$("h-sort").addEventListener("change", () => { store.set("hSort", $("h-sort").value); renderBrowser(); });
document.querySelector('[data-tab="heroes"]').addEventListener("click", () => { renderCompare(); renderBrowser(); });
$("rank").addEventListener("change", () => { if ($("tab-heroes").classList.contains("active")) { renderCompare(); renderBrowser(); } });

// ---------- best heroes by map ----------
// Map win rates are all-ranks only, so the selected rank shifts each hero by how they do at that rank vs overall.
let mapRole = store.get("mapRole", "damage"), mapMode = "all", mapPoolOnly = store.get("mapPoolOnly", false);
const openTips = new Set(); // "mapId|heroId" rows whose tips are expanded
function renderBestByMap() {
  const box = $("h-maps");
  const rank = $("rank").value;
  const tier = data.stats.byTier[rank] || data.stats.byTier.All, all = data.stats.byTier.All;
  document.querySelectorAll("#h-maproles button").forEach((b) => b.classList.toggle("on", b.dataset.role === mapRole));
  $("h-maphint").textContent = rank === "All"
    ? "Top 3 by win rate on each map (all ranks). Tap a hero for how to play them on that map, or their portrait for their page."
    : `Map win rate, adjusted by how each hero does in ${rank} compared with all ranks. Tap a hero for map tips, or their portrait for their page.`;
  document.querySelectorAll("#h-mapmodes button").forEach((b) => b.classList.toggle("on", b.dataset.mode === mapMode));
  document.querySelectorAll("#h-mappool button").forEach((b) => b.classList.toggle("on", (b.dataset.pool === "mine") === mapPoolOnly));
  const poolIds = pools[activePool] || [];
  const roleHeroes = byRole(mapRole).filter((h) => !mapPoolOnly || poolIds.includes(h.id));
  $("h-mappool").querySelector('[data-pool="mine"]').textContent = `Only "${activePool}"`;
  if (mapPoolOnly && !roleHeroes.length) {
    box.innerHTML = "";
    const go = el("button", { className: "primary", textContent: "Open My pools" });
    go.onclick = () => document.querySelector('nav [data-tab="pools"]').click();
    box.append(el("div", { className: "panel empty-report" }, el("h3", { textContent: `No ${ROLE_LABEL[mapRole].toLowerCase()} heroes in "${activePool}"` }),
      el("p", { className: "hint", textContent: "Add some to your pool, or switch back to All heroes." }), el("div", { className: "row" }, go)));
    return;
  }
  if (mapPoolOnly) $("h-maphint").textContent = `Your best ${ROLE_LABEL[mapRole].toLowerCase()} heroes from "${activePool}" on each map, so you know who to play. ` + $("h-maphint").textContent.replace(/^Top 3 by win rate on each map \(all ranks\)\. /, "");
  box.innerHTML = "";
  const MODE_ORDER = ["Control", "Escort", "Hybrid", "Push", "Flashpoint"];
  const maps = data.maps.filter((m) => mapMode === "all" || m.mode === mapMode).sort((a, b) => MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode) || a.name.localeCompare(b.name));
  const grid = el("div", { className: "bymap" });
  maps.forEach((m, i) => {
    const ms = data.stats.byMap[m.id] || {};
    const top = roleHeroes.filter((h) => ms[h.id] && all[h.id])
      .map((h) => {
        const shift = rank === "All" || !tier[h.id] ? 0 : tier[h.id].win - all[h.id].win;
        return { id: h.id, win: Math.round((ms[h.id].win + shift) * 10) / 10, raw: ms[h.id].win, shift };
      })
      .sort((a, b) => b.win - a.win).slice(0, 3);
    const img = mapImages[m.id]?.[0];
    grid.append(el("div", { className: "panel bymap-card", style: `--i:${Math.min(i, 20)}` },
      img ? artImg(img, { className: "mt-img", src: sized(img, 640), loading: "lazy" }) : null,
      el("div", { className: "bm-head" }, el("b", { textContent: m.name }), el("span", { className: "tag", textContent: m.mode })),
      el("div", { className: "bm-top" }, top.map((t, j) => {
        const key = `${m.id}|${t.id}`;
        const tips = el("div", { className: "bm-tips", hidden: !openTips.has(key) });
        const pic = heroLink(t.id);
        const b = el("button", { className: "bm-hero", ariaExpanded: String(openTips.has(key)), title: `${E.hero[t.id].name}: ${t.raw}% on ${m.name}${t.shift ? ` (${t.shift > 0 ? "+" : ""}${Math.round(t.shift * 10) / 10} in ${rank})` : ""}` },
          el("span", { className: "bm-n", textContent: j + 1 }), pic, el("span", { className: "bm-name", textContent: E.hero[t.id].name }), el("span", { className: t.win >= 50 ? "up" : "down", textContent: t.win + "%" }), el("span", { className: "bm-chev", textContent: "▾" }));
        const fill = async () => {
          if (tips.childElementCount) return;
          const h = E.hero[t.id], kit = await kitOf(t.id);
          const d = Math.round((t.raw - all[t.id].win) * 10) / 10;
          const statLine = `**${t.raw}%** win rate on ${m.name} vs **${all[t.id].win}%** on all maps (${d > 0 ? "+" : ""}${d}).`;
          tips.replaceChildren(el("ul", { className: "htp" }, mapTips(h, m, kit, statLine, CONTROL_POINTS[m.id]).map((x) => el("li", {}, ...rich(x)))));
        };
        if (openTips.has(key)) fill();
        b.onclick = () => {
          tips.hidden = !tips.hidden;
          tips.hidden ? openTips.delete(key) : openTips.add(key);
          b.setAttribute("aria-expanded", String(!tips.hidden)); b.classList.toggle("open", !tips.hidden);
          sfx.click(); if (!tips.hidden) fill();
        };
        if (openTips.has(key)) b.classList.add("open");
        return el("div", { className: "bm-row" }, b, tips);
      }))));
  });
  box.append(grid);
}
document.querySelectorAll("#h-maproles button").forEach((b) => (b.onclick = () => { mapRole = b.dataset.role; store.set("mapRole", mapRole); sfx.click(); renderBestByMap(); }));
document.querySelectorAll("#h-mapmodes button").forEach((b) => (b.onclick = () => { mapMode = b.dataset.mode; sfx.click(); renderBestByMap(); }));
document.querySelectorAll("#h-mappool button").forEach((b) => (b.onclick = () => { mapPoolOnly = b.dataset.pool === "mine"; store.set("mapPoolOnly", mapPoolOnly); sfx.click(); renderBestByMap(); }));
document.querySelector('[data-tab="maps"]').addEventListener("click", renderBestByMap);
$("rank").addEventListener("change", () => { if (isActive("maps")) renderBestByMap(); });

// ---------- first-visit tour ----------
const TOUR = [
  { tab: "custom", title: "Welcome to Pickwise", text: "This site helps you pick the right Overwatch hero for the map and both team comps, and explains why. Here's a 30-second tour." },
  { tab: "custom", title: "Custom mode", text: "Set the map, side and your rank, then click the team slots to add heroes. Your pool is ranked below with a grade. Click any card to see the reasons, or a portrait to open that hero's page. The Swap advisor helps mid-match." },
  { tab: "challenge", title: "Challenge mode", text: "You get a random map and teams, and you pick the best hero for your role from your pool. Build streaks, race the clock in Timed pick or Timed ban, vote for the best map for your hero in Map vote, pick the right perks in Perk pick, or see how long you last in Infinite. Restart run shows a review of the picks you missed. Press Space for the next round." },
  { tab: "daily", title: "Daily challenge", text: "Five rounds that are the same for everyone today, always at All ranks, so you can compare scores with friends. Pick a mode: Picks, Ban phase, Timed pick, Timed ban or Skins. Each mode, role and difficulty has its own daily." },
  { tab: "review", title: "Post-match review", text: "After a game, upload your scoreboard screenshot and tap each hero icon. You'll see how your pick rated for that map and those teams, and the best perks for next time." },
  { tab: "pools", title: "Your hero pool", text: "Click heroes here to build your pool, and make extra pools for friends. Then the Pool report shows your gaps, who to ban, and the best hero to learn next. Double-click a hero there to mark them as a priority." },
];
function startTour() {
  let i = 0;
  const card = el("div", { className: "panel tour-card" });
  const overlay = el("div", { className: "tour" }, card);
  const end = () => { store.set("toured", true); overlay.classList.add("closing"); setTimeout(() => overlay.remove(), 200); };
  const show = () => {
    const s = TOUR[i];
    document.querySelector(`nav [data-tab="${s.tab}"]`).click();
    const next = el("button", { className: "primary", textContent: i === TOUR.length - 1 ? "Let's go" : "Next" });
    next.onclick = () => { if (i === TOUR.length - 1) { sfx.select(); end(); } else { i++; show(); } };
    const skip = el("button", { textContent: "Skip" });
    skip.onclick = () => { sfx.click(); end(); };
    card.innerHTML = "";
    card.append(el("div", { className: "tour-dots" }, TOUR.map((_, k) => el("i", { className: k === i ? "on" : "" }))),
      el("h2", { textContent: s.title }), el("p", { textContent: s.text }), el("div", { className: "row" }, skip, next));
    card.classList.remove("swap"); void card.offsetWidth; card.classList.add("swap");
    next.focus({ preventScroll: true });
  };
  document.body.append(overlay);
  show();
}
$("help").onclick = () => { sfx.click(); startTour(); };

// ---------- init ----------
if (!loadMatchFromHash()) loadSetupFromHash();
$("g-friend").onclick = () => { sfx.click(); confirmSwitch("challenge", "g-friend", () => startMatch({ seed: newSeed(), role: $("g-role").value }), () => {}); };
refreshPoolSelects();
renderPoolGrid();
renderSlots();
renderCustom();
renderBoard();
renderHistory();
renderWeakSpots();
renderStreak();
renderAchievements(); paintRating();
$("settings").onclick = () => { sfx.click(); openSettings(); };
$("g-rating-box").onclick = () => { sfx.click(); openRating(); };
enhanceAll(document, { onOpen: () => sfx.click() });
newRound("challenge", true);
setBackdrop(mapSelect.value);
movePill();
if (!store.get("toured", false)) setTimeout(startTour, 700);

// ---------- patch changes (what moved since the last weekly refresh) ----------
function renderPatch() {
  const box = $("h-patch");
  box.innerHTML = "";
  const rank = $("rank").value;
  const now = data.stats.byTier[rank] || data.stats.byTier.All;
  const before = prevStats?.byTier?.[rank] || prevStats?.byTier?.All;
  if (!before) {
    box.append(el("p", { className: "hint", textContent: `Data from ${data.meta.builtAt}. Changes will show here after the next weekly refresh (every Wednesday), comparing each hero's win and pick rate with the week before.` }));
    return;
  }
  const rows = heroes.filter((h) => now[h.id] && before[h.id]).map((h) => ({ h, dw: Math.round((now[h.id].win - before[h.id].win) * 10) / 10, dp: Math.round((now[h.id].pick - before[h.id].pick) * 10) / 10, w: now[h.id].win }));
  const up = rows.filter((r) => r.dw >= 0.3).sort((a, b) => b.dw - a.dw).slice(0, 6);
  const down = rows.filter((r) => r.dw <= -0.3).sort((a, b) => a.dw - b.dw).slice(0, 6);
  const line = (r) => el("button", { className: "patch-row " + (r.dw > 0 ? "up" : "down"), onclick: () => openHeroSheet(r.h.id) }, portrait(r.h.id),
    el("div", { className: "patch-main" }, el("b", { textContent: r.h.name }), el("span", { textContent: `${r.w}% win · pick ${r.dp > 0 ? "+" : ""}${r.dp}` })),
    el("div", { className: "patch-d", textContent: `${r.dw > 0 ? "▲ +" : "▼ "}${r.dw}` }));
  box.append(el("p", { className: "hint", textContent: `Win rate change from ${prevStats.builtAt} to ${data.meta.builtAt} at ${rank === "All" ? "all ranks" : rank}. Click a hero for details.` }),
    el("div", { className: "patch-cols" },
      el("div", {}, el("h3", { className: "up", textContent: "Rising" }), up.length ? up.map(line) : el("p", { className: "hint", textContent: "Nobody moved up much." })),
      el("div", {}, el("h3", { className: "down", textContent: "Falling" }), down.length ? down.map(line) : el("p", { className: "hint", textContent: "Nobody dropped much." }))));
}
document.querySelector('[data-tab="heroes"]').addEventListener("click", renderPatch);
$("rank").addEventListener("change", () => { if ($("tab-heroes").classList.contains("active")) renderPatch(); });

// ---------- "Why not X?" ----------
function whyNot(id, { ctx, role, among = null }) {
  const name = (x) => E.hero[x].name;
  const rankIn = (c) => {
    let list = E.rankHeroes(c, { role });
    if (among) list = list.filter((r) => among.includes(r.heroId));
    return list;
  };
  const ranked = rankIn(ctx);
  const best = ranked[0];
  const mine = ranked.find((r) => r.heroId === id) || E.scoreHero(id, ctx);
  const pos = ranked.findIndex((r) => r.heroId === id) + 1;
  const gap = Math.round((best.score - mine.score) * 10) / 10;
  const isBest = best.heroId === id;
  const body = el("div", { className: "why" });
  body.append(el("div", { className: "why-head" }, portrait(id),
    el("div", {}, el("h2", { textContent: isBest ? `${name(id)} is already the best pick` : `Why not ${name(id)}?` }),
      el("p", { className: "hint", textContent: isBest ? "Here's what keeps them on top, and what could knock them off." : `#${pos} of ${ranked.length}, ${gap} points behind ${name(best.heroId)} (${best.score > 0 ? "+" : ""}${best.score} vs ${mine.score > 0 ? "+" : ""}${mine.score}).` }))));
  // Where the points are lost, factor by factor.
  const other = isBest ? ranked[1] : best;
  if (other) {
    const fm = Object.fromEntries(mine.factors.map((f) => [f.key, f])), fo = Object.fromEntries(other.factors.map((f) => [f.key, f]));
    const keys = [...new Set([...Object.keys(fm), ...Object.keys(fo)])]
      .map((k) => ({ k, d: Math.round(((fm[k]?.points ?? 0) - (fo[k]?.points ?? 0)) * 10) / 10 }))
      .filter((x) => Math.abs(x.d) >= 0.5).sort((x, y) => x.d - y.d);
    body.append(el("h3", { textContent: `Compared with ${name(other.heroId)}` }),
      el("ul", { className: "why-list" }, keys.length ? keys.map((x) => el("li", { className: x.d < 0 ? "bad" : "good" },
        el("b", { textContent: `${FACTOR_LABEL[x.k]}: ${x.d > 0 ? "+" : ""}${x.d}` }), " ", (x.d < 0 ? fo[x.k] : fm[x.k])?.headline ? `(${x.d < 0 ? name(other.heroId) + ": " + fo[x.k].headline : name(id) + ": " + fm[x.k].headline})` : "")) : [el("li", { textContent: "They score almost the same on every factor." })]));
  }
  // What would change the answer.
  const flips = [];
  if (!isBest) {
    for (const e of ctx.enemies) {
      const c2 = { ...ctx, enemies: ctx.enemies.filter((x) => x !== e) };
      if (rankIn(c2)[0]?.heroId === id) flips.push(`The enemy wasn't playing **${name(e)}**.`);
    }
    for (const a2 of ctx.allies) {
      const c2 = { ...ctx, allies: ctx.allies.filter((x) => x !== a2) };
      if (rankIn(c2)[0]?.heroId === id) flips.push(`Your team swapped off **${name(a2)}**.`);
    }
    if (ctx.side) {
      const c2 = { ...ctx, side: ctx.side === "attack" ? "defense" : "attack" };
      if (rankIn(c2)[0]?.heroId === id) flips.push(`You were on **${c2.side}** instead.`);
    }
    const tiers = data.tiers.filter((t) => t !== ctx.rank && rankIn({ ...ctx, rank: t })[0]?.heroId === id);
    if (tiers.length) flips.push(`You were playing in **${tiers.map((t) => (t === "All" ? "all ranks" : t)).join(", ")}**.`);
    const maps = data.maps.filter((m) => m.id !== ctx.mapId).filter((m) => {
      const side = SIDED.has(m.mode) ? ctx.side || "attack" : null;
      return rankIn({ ...ctx, mapId: m.id, side })[0]?.heroId === id;
    });
    if (maps.length) flips.push(`It was on **${maps.slice(0, 6).map((m) => m.name).join(", ")}**${maps.length > 6 ? ` and ${maps.length - 6} more` : ""}.`);
  } else if (ranked[1]) {
    const lead = Math.round((best.score - ranked[1].score) * 10) / 10;
    flips.push(`They lead **${name(ranked[1].heroId)}** by ${lead} points.`);
    for (const e of ctx.enemies) {
      const r2 = rankIn({ ...ctx, enemies: ctx.enemies.filter((x) => x !== e) });
      if (r2[0]?.heroId !== id) flips.push(`If the enemy dropped **${name(e)}**, ${name(r2[0].heroId)} would take over.`);
    }
  }
  body.append(el("h3", { textContent: isBest ? "How close is it?" : `${name(id)} would be the best pick if...` }),
    el("ul", { className: "why-list" }, flips.length ? flips.map((t) => el("li", {}, ...rich(t)))
      : [el("li", { textContent: `No single change gets them to #1 here. The gap is too big, so ${name(id)} is just a weaker fit for this setup.` })]));
  openModal(body, "why-sheet");
}

// ---------- settings: theme, text size, contrast, language, usage counts ----------
// Applied to <html> as classes. index.html applies them before the page paints, so there's no flash.
const LANGS = [["en", "English"], ["fr", "Français"], ["es", "Español"], ["pt", "Português (Brasil)"]];
// A function declaration, so code that runs while the page starts up can read settings before this line.
function settings() { return { theme: "dark", text: "normal", contrast: false, lang: "en", usage: true, ...store.get("settings", {}) }; }
function applySettings(s = settings()) {
  const h = document.documentElement;
  const light = s.theme === "light" || (s.theme === "system" && matchMedia("(prefers-color-scheme: light)").matches);
  h.classList.toggle("theme-light", light);
  h.classList.toggle("text-large", s.text === "large");
  h.classList.toggle("text-larger", s.text === "larger");
  h.classList.toggle("contrast", !!s.contrast);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", light ? "#f7efe7" : "#140f1d");
}
matchMedia("(prefers-color-scheme: light)").addEventListener?.("change", () => applySettings());
function setSetting(k, v) { store.set("settings", { ...store.get("settings", {}), [k]: v }); applySettings(); }
function openSettings() {
  const s = settings();
  const seg = (key, opts, label) => {
    const wrap = el("div", { className: "role-tabs set-seg", role: "group", ariaLabel: label });
    for (const [v, text] of opts) {
      const b = el("button", { className: s[key] === v ? "on" : "", textContent: text, ariaPressed: String(s[key] === v) });
      b.onclick = () => { sfx.click(); setSetting(key, v); wrap.querySelectorAll("button").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.ariaPressed = String(on); }); };
      wrap.append(b);
    }
    return el("div", { className: "set-row" }, el("span", { className: "set-label", textContent: label }), wrap);
  };
  const check = (key, label, hint) => {
    const box = el("input", { type: "checkbox", checked: !!s[key] });
    box.onchange = () => { sfx.click(); setSetting(key, box.checked); };
    return el("div", { className: "set-row" }, el("label", { className: "check" }, box, " " + label), hint ? el("p", { className: "hint", textContent: hint }) : null);
  };
  const lang = el("select", { ariaLabel: "Language" });
  for (const [v, text] of LANGS) lang.append(el("option", { value: v, textContent: text, selected: s.lang === v }));
  lang.onchange = () => { setSetting("lang", lang.value); location.reload(); };
  const body = el("div", { className: "settings-sheet" },
    el("h2", {}, "Set", el("span", { textContent: "tings" })),
    seg("theme", [["dark", "Dark"], ["light", "Light"], ["system", "Match my device"]], "Theme"),
    seg("text", [["normal", "Normal"], ["large", "Large"], ["larger", "Larger"]], "Text size"),
    check("contrast", "High contrast", "Stronger text, borders and panels, and a dimmer background picture."),
    el("div", { className: "set-row" }, el("label", { className: "set-label", textContent: "Language" }), lang,
      el("p", { className: "hint", textContent: "Menus, buttons and headings are translated. Hero reasons and tips stay in English for now." })),
    check("usage", "Share anonymous usage counts", "Counts how often each mode is played, as a daily total. No account, name, device ID or IP address is stored."));
  openModal(body, "settings-modal");
  enhanceSelect(lang, { onOpen: () => sfx.click() });
}
applySettings();
// Translations load only for players who picked another language.
if (settings().lang !== "en") import("./i18n.js?v=27").then((m) => m.startTranslating(settings().lang)).catch(() => {});

// ---------- offline indicator ----------
// The app works offline from saved files (sw.js). A small pill says so, and a note says when you're back.
{
  const pill = el("div", { className: "offline-pill", role: "status", hidden: navigator.onLine }, el("i"), el("span", { textContent: "You're offline. Using saved data." }));
  document.body.append(pill);
  addEventListener("offline", () => { pill.hidden = false; });
  addEventListener("online", () => { pill.hidden = true; toast("Back online."); });
}

// ---------- install as an app (PWA) ----------
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").then(watchForUpdates).catch(() => {});
}

// ---------- "new version" notice ----------
// A tab or installed app can stay open for days on an old version. The browser fetches sw.js again when we ask;
// a changed one installs, takes over this page (skipWaiting + clients.claim) and fires controllerchange.
// The first install on a new visitor also fires it, so only a page that already had a worker gets the notice.
function watchForUpdates(reg) {
  const sw = navigator.serviceWorker;
  const hadWorker = !!sw.controller;
  let shown = false;
  sw.addEventListener("controllerchange", () => { if (hadWorker && !shown) { shown = true; showUpdateNotice(); } });
  let last = Date.now();
  const check = () => { if (document.hidden || shown || Date.now() - last < 60e3) return; last = Date.now(); reg.update().catch(() => {}); };
  document.addEventListener("visibilitychange", check);
  setInterval(check, 30 * 60e3);
}
function showUpdateNotice() {
  const bar = el("div", { className: "update-bar", role: "status" },
    el("span", { textContent: "A new version of Pickwise is ready." }),
    el("button", { className: "primary update-go", textContent: "Refresh", onclick: () => location.reload() }),
    el("button", { className: "update-later", textContent: "Later", onclick: () => bar.remove() }));
  document.body.append(bar);
}
{
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let deferred = null;
  const btn = $("install");
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; btn.hidden = false; });
  addEventListener("appinstalled", () => { btn.hidden = true; deferred = null; });
  if (!standalone && ios) btn.hidden = false;
  btn.onclick = async () => {
    sfx.click();
    if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; btn.hidden = true; return; }
    openModal(el("div", { className: "install-help" },
      el("h2", { textContent: "Add to your Home Screen" }),
      el("ol", {},
        el("li", {}, "Tap the ", el("b", { textContent: "Share" }), " button in Safari (the square with an arrow)."),
        el("li", {}, "Scroll down and tap ", el("b", { textContent: "Add to Home Screen" }), "."),
        el("li", {}, "Tap ", el("b", { textContent: "Add" }), ". It opens full screen like an app, and works offline once loaded.")),
      el("p", { className: "hint", textContent: "On Android Chrome, use the menu (⋮) and pick Install app if this button doesn't prompt you." })));
  };
}

// ---------- Post-match review: read a scoreboard screenshot, then rate your pick ----------
// The screenshot never leaves the device: it's drawn on a canvas here, and each tapped icon is shrunk to a
// 6x6 color fingerprint and matched against the hero portraits' fingerprints (data/portrait-prints.json).
// Matching is limited to the role of the slot (scoreboards list tank, damage, damage, support, support),
// and you confirm or fix every hero, because icon art, borders and screenshot quality vary.
let printData = null;
const loadPrints = () => (printData ||= fetch("data/portrait-prints.json").then((r) => (r.ok ? r.json() : null)).catch(() => null));
const review = { img: null, slots: Array.from({ length: 10 }, () => ({ id: "", pts: null, sugg: [], thumb: null })), active: 0, me: 1, map: "", size: store.get("rvSize", 4) };
const RV_ROLE = (i) => ROLE_SLOTS[i % 5];
const rvTeam = (i) => (i < 5 ? "Your team" : "Enemy team");
function printFrom(canvas) {
  const n = 6, big = 30, c = el("canvas", { width: big, height: big }), g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.drawImage(canvas, 0, 0, big, big);
  const px = g.getImageData(0, 0, big, big).data, out = new Array(n * n * 3).fill(0), k = big / n;
  for (let y = 0; y < big; y++) for (let x = 0; x < big; x++) {
    const o = (y * big + x) * 4, cell = (Math.floor(y / k) * n + Math.floor(x / k)) * 3;
    for (let ch = 0; ch < 3; ch++) out[cell + ch] += px[o + ch] / (k * k);
  }
  return out;
}
const hexPrint = (hex) => Array.from({ length: hex.length / 2 }, (_, i) => parseInt(hex.substr(i * 2, 2), 16));
// Distance with each color channel's average taken out (screenshots are often darker or tinted), plus a bit of raw color.
function printDist(a, b) {
  const mean = (v, ch) => { let s = 0; for (let i = ch; i < v.length; i += 3) s += v[i]; return s / (v.length / 3); };
  let d = 0;
  for (let ch = 0; ch < 3; ch++) {
    const ma = mean(a, ch), mb = mean(b, ch);
    for (let i = ch; i < a.length; i += 3) { const x = (a[i] - ma) - (b[i] - mb); d += x * x + 0.25 * (a[i] - b[i]) ** 2; }
  }
  return Math.sqrt(d / a.length);
}
async function readIcon(i, cx, cy) {
  const P = await loadPrints();
  const img = review.img, side = Math.max(8, (review.size / 100) * img.width), inner = side * 0.8;
  const crop = el("canvas", { width: 64, height: 64 });
  crop.getContext("2d").drawImage(img, cx - inner / 2, cy - inner / 2, inner, inner, 0, 0, 64, 64);
  const fp = printFrom(crop);
  const role = RV_ROLE(i), taken = new Set(review.slots.filter((s, j) => j !== i && Math.floor(j / 5) === Math.floor(i / 5)).map((s) => s.id));
  const ranked = byRole(role).filter((h) => P?.prints?.[h.id]).map((h) => ({ id: h.id, d: printDist(fp, hexPrint(P.prints[h.id])) })).sort((a, b) => a.d - b.d);
  const free = ranked.filter((r) => !taken.has(r.id));
  const slot = review.slots[i];
  slot.pts = { x: cx / img.width, y: cy / img.height };
  slot.thumb = crop.toDataURL("image/jpeg", 0.8);
  slot.sugg = (free.length ? free : ranked).slice(0, 3).map((r) => r.id);
  slot.id = slot.sugg[0] || "";
}
function renderReview() {
  const work = $("rv-work");
  // Re-rendering after each tap shouldn't move the page or the zoomed image.
  const sc = work.querySelector(".rv-scroll"), keep = [scrollY, sc?.scrollLeft, sc?.scrollTop];
  work.style.minHeight = work.offsetHeight + "px";
  work.replaceChildren();
  $("rv-result").replaceChildren();
  const started = review.img || review.manual;
  $("rv-reset").hidden = !started;
  if (!started) return;
  const slotsBox = el("div", { className: "rv-slots" });
  [0, 5].forEach((start) => {
    const team = el("div", { className: "rv-team " + (start ? "enemy" : "ally") }, el("h3", { textContent: rvTeam(start) }));
    for (let i = start; i < start + 5; i++) {
      const s = review.slots[i];
      const row = el("div", { className: "rv-slot" + (review.img && review.active === i ? " active" : "") + (i === review.me ? " me" : "") });
      const pickBtn = el("button", { className: "rv-hero", title: "Choose the hero by hand" }, s.id ? portrait(s.id) : el("div", { className: "portrait", textContent: "?" }),
        el("span", {}, el("small", { textContent: `${i % 5 + 1}. ${ROLE_LABEL[RV_ROLE(i)]}` }), el("b", { textContent: s.id ? E.hero[s.id].name : review.img ? "Tap the icon" : "Choose" })));
      pickBtn.onclick = () => openPicker(RV_ROLE(i), s.id, new Set(review.slots.slice(start, start + 5).map((x) => x.id)), (id) => { s.id = id; s.sugg = []; renderReview(); });
      row.append(s.thumb ? el("img", { className: "rv-thumb", src: s.thumb, alt: "Your tap" }) : null, pickBtn);
      if (review.img) {
        const aim = el("button", { className: "ghost small", textContent: review.active === i ? "Tapping…" : s.pts ? "Re-tap" : "Tap" });
        aim.onclick = () => { review.active = i; renderReview(); };
        row.append(aim);
      }
      if (start === 0) {
        const me = el("label", { className: "rv-me" }, el("input", { type: "radio", name: "rv-me", checked: i === review.me }), "Me");
        me.firstChild.onchange = () => { review.me = i; renderReview(); };
        row.append(me);
      }
      if (s.sugg.length > 1) row.append(el("div", { className: "rv-sugg" }, el("small", { textContent: "Or:" }), s.sugg.filter((x) => x !== s.id).map((x) => {
        const b = el("button", { className: "chip", title: E.hero[x].name }, portrait(x), E.hero[x].name);
        b.onclick = () => { s.id = x; renderReview(); };
        return b;
      })));
      team.append(row);
    }
    slotsBox.append(team);
  });
  let stage = null;
  if (review.img) {
    const wrap = el("div", { className: "rv-stage" });
    const c = el("canvas", { width: review.img.width, height: review.img.height, className: "rv-canvas" });
    c.getContext("2d").drawImage(review.img, 0, 0);
    wrap.append(c);
    review.slots.forEach((s, i) => s.pts && wrap.append(el("span", { className: "rv-mark " + (i < 5 ? "ally" : "enemy"), textContent: i % 5 + 1,
      style: `left:${s.pts.x * 100}%;top:${s.pts.y * 100}%;width:${review.size}%;` })));
    c.addEventListener("click", async (e) => {
      const r = c.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * review.img.width, y = ((e.clientY - r.top) / r.height) * review.img.height;
      const i = review.active;
      await readIcon(i, x, y);
      sfx.select();
      const next = review.slots.findIndex((s, j) => j > i && !s.pts);
      review.active = next >= 0 ? next : Math.min(9, i + 1);
      renderReview();
    });
    const size = el("input", { type: "range", min: 2, max: 10, step: 0.5, value: review.size });
    size.oninput = () => { review.size = +size.value; store.set("rvSize", review.size); wrap.querySelectorAll(".rv-mark").forEach((m) => (m.style.width = review.size + "%")); };
    const zoomBtn = el("button", { className: "ghost small", textContent: review.zoom ? "Zoom out" : "Zoom in to tap" });
    zoomBtn.onclick = () => { review.zoom = !review.zoom; sfx.click(); renderReview(); };
    stage = el("div", { className: "panel rv-image" },
      el("p", { className: "rv-step" }, el("b", { textContent: `Now tap: ${rvTeam(review.active)}, slot ${review.active % 5 + 1} (${ROLE_LABEL[RV_ROLE(review.active)]})` }),
        el("span", { className: "hint", textContent: " Tap the middle of each hero icon, top to bottom: your team, then the enemy team. Small icons are easier to hit zoomed in." })),
      el("div", { className: "rv-scroll" + (review.zoom ? " zoomed" : "") }, wrap),
      el("div", { className: "row rv-tools" }, zoomBtn),
      el("label", { className: "rv-size" }, "Icon size", size, el("span", { className: "hint", textContent: "Make the circle about as big as one icon." })));
  }
  const mapSel = el("select", { id: "rv-map" }, el("option", { value: "", textContent: "Which map?" }));
  for (const mode of data.modes) mapSel.append(el("optgroup", { label: mode }, data.maps.filter((x) => x.mode === mode).map((x) => el("option", { value: x.id, textContent: x.name }))));
  mapSel.value = review.map;
  mapSel.onchange = () => { review.map = mapSel.value; renderReviewResult(); };
  const rate = el("button", { className: "primary", textContent: "Rate my pick" });
  rate.onclick = () => { sfx.click(); renderReviewResult(true); };
  work.append(el("div", { className: "rv-grid" + (review.img ? "" : " no-img") }, stage, el("div", { className: "panel rv-side" }, slotsBox,
    el("div", { className: "row rv-go" }, el("label", {}, "Map", mapSel), rate))));
  enhanceSelect(mapSel, { onOpen: () => sfx.click() });
  const sc2 = work.querySelector(".rv-scroll");
  if (sc2 && keep[1] != null) { sc2.scrollLeft = keep[1]; sc2.scrollTop = keep[2]; }
  work.style.minHeight = "";
  scrollTo({ top: keep[0] });
  renderReviewResult();
}
function renderReviewResult(scroll = false) {
  const box = $("rv-result");
  box.replaceChildren();
  const me = review.slots[review.me].id;
  const allies = review.slots.slice(0, 5).map((s) => s.id).filter((id, i) => id && i !== review.me);
  const enemies = review.slots.slice(5).map((s) => s.id).filter(Boolean);
  const missing = [!me && "your hero (the slot marked Me)", !review.map && "the map", enemies.length < 3 && "at least 3 enemies"].filter(Boolean);
  if (missing.length) { if (scroll) box.append(el("p", { className: "panel hint", textContent: `Add ${missing.join(", ")} first.` })); return; }
  const role = E.hero[me].role;
  const ctx = { rank: $("rank").value, mapId: review.map, side: null, allies, enemies };
  const g = E.gradePick(me, ctx, role);
  const ranked = E.rankHeroes(ctx, { role });
  const best = ranked[0], mine = ranked.find((r) => r.heroId === me);
  const diffs = me !== best.heroId ? factorDiffs({ ctx, bans: false }, best, mine) : [];
  const max = Math.max(1, ...ranked.map((r) => Math.abs(r.score)));
  const m = E.map[review.map];
  box.append(el("div", { className: "panel verdict rv-verdict" }, el("div", { className: "grade " + g.grade, textContent: g.grade }),
    el("div", {}, el("div", { className: "title", textContent: `${E.hero[me].name}: #${g.position} of ${g.of} ${ROLE_LABEL[role].toLowerCase()} heroes on ${m.name}` }),
      el("div", { className: "hint", textContent: me === best.heroId ? "The best pick for these teams and this map in the current meta." : `Best was ${E.hero[best.heroId].name} (${signed1(best.score)} vs your ${signed1(mine.score)}). Rated with ${ctx.rank === "All" ? "all ranks" : ctx.rank} stats from the current patch.` }))),
    diffs.length ? el("div", { className: "panel hd-diffs" }, el("span", { className: "hd-label", textContent: `Why ${E.hero[best.heroId].name} rated higher` }),
      el("div", { className: "diff-chips" }, diffs.map((d) => el("span", { className: "diff-chip " + (d.d > 0 ? "good" : "bad"), textContent: d.text })))) : null,
    el("h3", { className: "cmp-h" }, "Your ", el("span", { textContent: "pick" })), resultCard(mine, { open: true, grade: g.grade, max, why: { ctx, role } }),
    el("h3", { className: "cmp-h" }, "Top ", el("span", { textContent: "picks here" })), ...ranked.slice(0, 3).map((r, i) => resultCard(r, { i, max, why: { ctx, role } })),
    perkBox(me, perkCtx(ctx), { title: `Best perks for ${E.hero[me].name} in this game`, sub: "A rule of thumb for next time." }) || "");
  box.lastChild?.classList?.add("panel", "rv-perks");
  if (scroll) box.firstChild.scrollIntoView({ behavior: "smooth", block: "center" });
}
$("rv-file").addEventListener("change", (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  const url = URL.createObjectURL(f), img = new Image();
  img.onload = () => {
    review.img = img; review.manual = false; review.active = 0;
    review.slots.forEach((s) => Object.assign(s, { pts: null, sugg: [], thumb: null }));
    loadPrints(); sfx.open(); renderReview();
  };
  img.onerror = () => { $("rv-work").replaceChildren(el("p", { className: "panel hint", textContent: "That file couldn't be opened as an image. Try a PNG or JPG screenshot." })); };
  img.src = url;
  e.target.value = "";
});
// The upload label works with Enter and Space like a button.
document.querySelector(".file-btn").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("rv-file").click(); } });
$("rv-manual").onclick = () => { sfx.click(); review.manual = true; renderReview(); };
$("rv-reset").onclick = () => { sfx.click(); review.img = null; review.manual = false; review.map = ""; review.me = 1; review.slots.forEach((s) => Object.assign(s, { id: "", pts: null, sugg: [], thumb: null })); renderReview(); };
$("rv-bt-body").append(
  el("p", {}, el("b", { textContent: "Not right now. " }), "Blizzard has no public API for Overwatch match history, so there's nothing a site like this can ask for your games. Your public career profile on overwatch.blizzard.com only shows totals (time played, wins, eliminations per hero), not each match with the map and both teams."),
  el("p", {}, "The profile page also can't be read from here: browsers block one site from reading another site's pages unless that site allows it (CORS), and this site has no server of its own to fetch it. Tracker sites that show match history get it from their own desktop apps or overlays that read your game while you play."),
  el("p", { className: "hint" }, "Sources: ",
    el("a", { href: "https://us.forums.blizzard.com/en/blizzard/t/subject-developer-inquiry-overwatch-match-data-api-access/59808", target: "_blank", rel: "noopener", textContent: "developer question on the Blizzard forums" }), ", ",
    el("a", { href: "https://overwatch.blizzard.com/en-us/rates", target: "_blank", rel: "noopener", textContent: "Blizzard's hero stats page" }), " (hero totals only), ",
    el("a", { href: "https://wecoach.gg/blog/article/the-best-overwatch-2-trackers-in-2026", target: "_blank", rel: "noopener", textContent: "how trackers get their data" }), "."));
renderReview();
