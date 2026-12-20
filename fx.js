// Visual and sound effects: map backdrops, count-ups, confetti, and soft synthesized sounds.

// Original painted backdrop per map: [sky, horizon, accent light]
export const MAP_PALETTES = {
  "antarctic-peninsula": ["#a9d6ef", "#e8f4fb", "#5fa8d3"], busan: ["#3b2a6b", "#ff7eb6", "#34d6ff"],
  ilios: ["#7cc6f2", "#fbe7c6", "#ffffff"], "lijiang-tower": ["#2b1b3f", "#ff5a5f", "#ffc857"],
  nepal: ["#9fc5e8", "#f4f1ea", "#c8a26b"], oasis: ["#3a6f8f", "#f6c48e", "#f5e6c8"],
  samoa: ["#2ec4b6", "#ffd166", "#ff9f68"], "circuit-royal": ["#1b2a4a", "#6c8ebf", "#c9a227"],
  dorado: ["#5b2a86", "#ff9a5a", "#ffd56b"], havana: ["#2a9d8f", "#ffb86b", "#f4d35e"],
  junkertown: ["#7a3e1d", "#d98b3a", "#f2c14e"], rialto: ["#4f7cac", "#f7b267", "#f4845f"],
  "route-66": ["#264653", "#e76f51", "#f4a261"], "shambali-monastery": ["#b8d8f2", "#e9e2d0", "#9a6b4b"],
  "watchpoint-gibraltar": ["#6ec6ff", "#f2e9dc", "#ff8a3d"], "blizzard-world": ["#8ecae6", "#ffb703", "#fb8500"],
  eichenwalde: ["#4a4e69", "#c9ada7", "#f2a65a"], hollywood: ["#6a4c93", "#ffadad", "#ffd6a5"],
  "kings-row": ["#1d2d44", "#3e5c76", "#f0c674"], midtown: ["#7fb7e6", "#e2e2e2", "#ff6b6b"],
  "neon-junction": ["#1a1033", "#ff2e88", "#00e5ff"], numbani: ["#2e8b57", "#ffb347", "#fff1c1"],
  paraiso: ["#06d6a0", "#ffd166", "#ef476f"], colosseo: ["#8d5524", "#f4a261", "#e9c46a"],
  esperanca: ["#a8dadc", "#f1faee", "#e63946"], "new-queen-street": ["#5c6b73", "#9db4c0", "#e0a458"],
  runasapi: ["#354f52", "#84a98c", "#f6bd60"], aatlis: ["#6d597a", "#f6d6a8", "#d08c60"],
  "new-junk-city": ["#4b2e1e", "#c97c3d", "#f9c74f"], suravasa: ["#7fc8a9", "#f9c6c9", "#f7a072"],
};

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- page background ----------
// The background used to be five full-screen layers (base gradient, aurora with a 70px blur and a mask,
// two map backdrops with a saturate filter, and a vignette with an "overlay" film grain too faint to see
// on the dark background, now left out), which the browser
// re-blended on every frame it drew. On Windows browsers that draw in software or have a busy GPU
// (Opera GX), that alone filled the frame budget. Now the same picture is painted once into one canvas,
// and only repainted when the map or the window size changes. A map change crossfades two canvases.
const AURORA_STOPS = [[255, 193, 120, 0.35], [255, 127, 150, 0.3], [155, 123, 255, 0.35], [90, 200, 255, 0.18], [255, 193, 120, 0.35]];
const AS = 8; // the aurora is computed at 1/8 size and scaled up (it's a 70px blur, so no detail is lost)
let auroraCache = null;
// conic-gradient + radial mask + blur(70px), computed by hand in premultiplied color like CSS does.
function auroraCanvas(W, H) {
  const key = W + "x" + H;
  if (auroraCache?.key === key) return auroraCache;
  const BLUR = 70 / AS;
  const w0 = Math.max(1, Math.ceil(W / AS)), h0 = Math.max(1, Math.ceil(H / AS));
  const pad = Math.ceil(BLUR * 2), w = w0 + pad * 2, h = h0 + pad * 2;
  const buf = [0, 1, 2, 3].map(() => new Float32Array(w * h));
  for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) {
    const px = x + 0.5 - w0 / 2, py = y + 0.5 - h0 / 2;
    const t = (Math.atan2(px, -py) / (2 * Math.PI) + 1) % 1; // from 0deg: top, clockwise
    const f = t * 4, i = Math.min(3, Math.floor(f)), u = f - i, A = AURORA_STOPS[i], B = AURORA_STOPS[i + 1];
    const d = Math.hypot(px / (w0 / 2), py / (h0 / 2)); // mask: radial-gradient(closest-side, #000 30%, transparent 75%)
    const m = d <= 0.3 ? 1 : d >= 0.75 ? 0 : 1 - (d - 0.3) / 0.45;
    const k = (y + pad) * w + x + pad;
    for (let ch = 0; ch < 3; ch++) buf[ch][k] = (A[ch] * A[3] + (B[ch] * B[3] - A[ch] * A[3]) * u) * m;
    buf[3][k] = (A[3] + (B[3] - A[3]) * u) * m;
  }
  // Three box blurs come close to a gaussian blur of that radius.
  const r = Math.max(1, Math.round((Math.sqrt(4 * BLUR * BLUR + 1) - 1) / 2));
  const tmp = new Float32Array(w * h);
  const pass = (src, dst, len, n, step, lineStep) => {
    for (let l = 0; l < n; l++) {
      const o = l * lineStep; let sum = 0;
      for (let j = -r; j <= r; j++) sum += src[o + Math.min(len - 1, Math.max(0, j)) * step];
      for (let j = 0; j < len; j++) {
        dst[o + j * step] = sum / (2 * r + 1);
        sum += src[o + Math.min(len - 1, j + r + 1) * step] - src[o + Math.max(0, j - r) * step];
      }
    }
  };
  for (const ch of buf) for (let k = 0; k < 3; k++) { pass(ch, tmp, w, h, 1, w); pass(tmp, ch, h, w, w, 1); }
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d"), img = g.createImageData(w, h);
  for (let k = 0; k < w * h; k++) {
    const al = buf[3][k];
    img.data[k * 4 + 3] = Math.round(al * 255);
    if (al > 0) for (let ch = 0; ch < 3; ch++) img.data[k * 4 + ch] = Math.round(Math.min(255, buf[ch][k] / al));
  }
  g.putImageData(img, 0, 0);
  return (auroraCache = { key, canvas: c, pad });
}
// An elliptical radial gradient, like CSS radial-gradient(rx ry at cx cy, ...). Stops are [offset, r, g, b, a].
function ellipse(g, cx, cy, rx, ry, stops, W, H) {
  g.save();
  g.translate(cx, cy); g.scale(rx, ry);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [o, r, gg, b, a] of stops) gr.addColorStop(o, `rgba(${r},${gg},${b},${a})`);
  g.fillStyle = gr;
  g.fillRect(-cx / rx, -cy / ry, W / rx, H / ry);
  g.restore();
}
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
// The map backdrop's colors, with the old `filter: saturate(1.1)` applied to them (same matrix as CSS).
function saturate(hex, s = 1.1) {
  const c = rgb(hex);
  const m = [[0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s], [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s], [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s]];
  return m.map((r) => Math.max(0, Math.min(255, Math.round(r[0] * c[0] + r[1] * c[1] + r[2] * c[2]))));
}
let scratch = null;
function paintScene(c, mapId) {
  // Painted at half size: it's all soft gradients, so scaled up it looks the same, and it's 4x quicker.
  const W = Math.ceil(innerWidth / 2), H = Math.ceil(innerHeight / 2);
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.scale(0.5, 0.5);
  return paintSceneAt(g, mapId, innerWidth, innerHeight);
}
// The parts that never change with the map (base color, glows, aurora), kept until the window resizes.
let baseCache = null;
function baseLayer(W, H) {
  const phone = matchMedia("(max-width: 760px)").matches, key = `${W}x${H}|${phone}`;
  if (baseCache?.key === key) return baseCache.canvas;
  const c = document.createElement("canvas");
  c.width = Math.ceil(W / 2); c.height = Math.ceil(H / 2);
  const g = c.getContext("2d");
  g.scale(0.5, 0.5);
  const bg = rgb(getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#140f1d");
  g.fillStyle = `rgb(${bg})`; g.fillRect(0, 0, W, H);
  // The page's base glow (was the body background).
  ellipse(g, 0.1 * W, -0.1 * H, 1200, 700, [[0, 155, 123, 255, 0.22], [0.6, 155, 123, 255, 0]], W, H);
  ellipse(g, 1.1 * W, 0.1 * H, 1000, 600, [[0, 255, 127, 150, 0.16], [0.6, 255, 127, 150, 0]], W, H);
  // Aurora: a box 20vmax bigger than the window on each side.
  const vmax = Math.max(W, H) / 100, ext = 20 * vmax, aw = W + 2 * ext, ah = H + 2 * ext;
  const a = auroraCanvas(Math.round(aw), Math.round(ah));
  g.globalAlpha = phone ? 0.4 : 0.55;
  g.imageSmoothingQuality = "high";
  g.drawImage(a.canvas, -ext - a.pad * AS, -ext - a.pad * AS, a.canvas.width * AS, a.canvas.height * AS);
  baseCache = { key, canvas: c };
  return c;
}
function paintSceneAt(g, mapId, W, H) {
  const base = baseLayer(W, H);
  g.drawImage(base, 0, 0, base.width * 2, base.height * 2);
  // Map backdrop, drawn on its own and then laid on at 75% (as the layer's opacity did).
  const pal = MAP_PALETTES[mapId] || (mapId ? ["#3a2a35", "#6b4a4f", "#ffb26b"] : null);
  if (pal) {
    const [sky, horizon, light] = pal.map((x) => saturate(x));
    scratch ||= document.createElement("canvas");
    scratch.width = Math.ceil(W / 2); scratch.height = Math.ceil(H / 2);
    const s = scratch.getContext("2d");
    s.scale(0.5, 0.5);
    // linear-gradient(170deg, sky 0%, horizon 70%, sky 100%)
    const ang = (170 * Math.PI) / 180, dx = Math.sin(ang), dy = -Math.cos(ang), len = Math.abs(W * dx) + Math.abs(H * dy);
    const lg = s.createLinearGradient(W / 2 - (dx * len) / 2, H / 2 - (dy * len) / 2, W / 2 + (dx * len) / 2, H / 2 + (dy * len) / 2);
    lg.addColorStop(0, `rgb(${sky})`); lg.addColorStop(0.7, `rgb(${horizon})`); lg.addColorStop(1, `rgb(${sky})`);
    s.fillStyle = lg; s.fillRect(0, 0, W, H);
    ellipse(s, 0.2 * W, 0.85 * H, 0.8 * W, 0.6 * H, [[0, ...horizon, 0xaa / 255], [0.7, ...horizon, 0]], W, H);
    ellipse(s, 0.75 * W, 0.18 * H, 0.6 * W, 0.45 * H, [[0, ...light, 0xcc / 255], [0.7, ...light, 0]], W, H);
    g.globalAlpha = 0.75; g.drawImage(scratch, 0, 0, scratch.width * 2, scratch.height * 2); g.globalAlpha = 1;
  }
  // Vignette: radial-gradient(ellipse at 50% 30%, ...) sized to the farthest corner.
  ellipse(g, 0.5 * W, 0.3 * H, 0.5 * W * Math.SQRT2, 0.7 * H * Math.SQRT2, [[0, 20, 15, 29, 0], [0.55, 20, 15, 29, 0.55], [1, 14, 10, 22, 0.95]], W, H);
}
let sceneMap, sceneSize = "", sceneJob = 0;
function sceneHost() {
  let host = document.querySelector(".scene");
  if (!host) { host = document.createElement("div"); host.className = "scene"; document.body.prepend(host); }
  return host;
}
// Scale the half-size picture up to the window's size. From an encoded copy, the browser decodes and
// resizes on a background thread.
async function fullSize(half) {
  const W = innerWidth, H = innerHeight;
  try {
    const small = await new Promise((res) => half.toBlob(res));
    return await createImageBitmap(small, { resizeWidth: W, resizeHeight: H, resizeQuality: "high" });
  } catch {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(half, 0, 0, W, H);
    return createImageBitmap(c);
  }
}
// Painted when the browser is idle (right after the new round is on screen), so it never delays a click.
const whenIdle = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 300 }) : setTimeout(f, 30));
function showScene(mapId, fade) {
  const job = ++sceneJob;
  whenIdle(() => job === sceneJob && paintAndShow(mapId, fade, job));
}
function paintAndShow(mapId, fade, job) {
  const host = sceneHost();
  const half = document.createElement("canvas");
  paintScene(half, mapId);
  sceneSize = innerWidth + "x" + innerHeight;
  // Shown full size through a "bitmaprenderer" canvas: the picture is handed over as is (no copy, no
  // re-upload each frame), and a picture the size of the window is the cheapest thing to draw.
  fullSize(half).then((bmp) => {
    if (job !== sceneJob) return bmp.close();
    const c = document.createElement("canvas");
    c.width = bmp.width; c.height = bmp.height;
    c.getContext("bitmaprenderer").transferFromImageBitmap(bmp);
    const old = [...host.children];
    if (!fade || !old.length || reducedMotion()) { old.forEach((o) => o.remove()); host.append(c); return; }
    c.className = "in";
    host.append(c);
    requestAnimationFrame(() => requestAnimationFrame(() => c.classList.remove("in")));
    // Drop the old picture once the new one has faded in, so only one full-screen layer stays.
    setTimeout(() => old.forEach((o) => o.isConnected && o.remove()), 1300);
  });
}
/** Crossfade the page backdrop to a map's palette. */
export function setBackdrop(mapId) {
  if (mapId === sceneMap) return; // same map: nothing to repaint
  const first = sceneMap === undefined;
  sceneMap = mapId;
  showScene(mapId, !first);
}
/** Repaint the background after the window's shape changes a lot (phones' toolbars don't count). */
export function resizeScene() {
  const [w, h] = sceneSize.split("x").map(Number);
  if (!w || innerWidth !== w || Math.abs(innerHeight - h) / h > 0.2) showScene(sceneMap, false);
}

/** Animate a number from 0 (or its current value) to target. */
export function countUp(node, target, { duration = 700, prefix = true } = {}) {
  const fmt = (v) => (prefix && v > 0 ? "+" : "") + (Math.round(v * 10) / 10);
  if (reducedMotion()) { node.textContent = fmt(target); return; }
  const from = parseFloat(node.dataset.value || 0);
  node.dataset.value = target;
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / duration), e = 1 - (1 - k) ** 3;
    node.textContent = fmt(from + (target - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Burst of confetti from a point (or the top of the screen). */
export function confetti(x = innerWidth / 2, y = innerHeight / 3, count = 140) {
  if (reducedMotion()) return;
  const c = document.createElement("canvas");
  c.className = "confetti";
  c.width = innerWidth; c.height = innerHeight;
  document.body.append(c);
  const ctx = c.getContext("2d");
  const colors = ["#ffb26b", "#ff8fa3", "#ffd97d", "#9ee6c3", "#8ec5ff", "#c3a6ff"];
  const parts = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 9;
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, r: 4 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[(Math.random() * colors.length) | 0], round: Math.random() < 0.4 };
  });
  const t0 = performance.now();
  // Clears only the area the pieces covered last frame, skips pieces that have fallen off screen, and
  // stops as soon as every piece is gone (most bursts end well before the 2.6 s limit).
  let box = null;
  const draw = (t) => {
    if (box) ctx.clearRect(box[0] - 12, box[1] - 12, box[2] - box[0] + 24, box[3] - box[1] + 24);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, alive = 0;
    for (const p of parts) {
      if (p.gone) continue;
      p.vy += 0.28; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      if (p.y > c.height + 20 || p.x < -20 || p.x > c.width + 20) { if (p.vy > 0) p.gone = true; continue; }
      alive++;
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
      ctx.setTransform(Math.cos(p.rot), Math.sin(p.rot), -Math.sin(p.rot), Math.cos(p.rot), p.x, p.y); ctx.fillStyle = p.c;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.r / 1.6, 0, 7); ctx.fill(); } else ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    box = alive ? [x0, y0, x1, y1] : null;
    if (alive && t - t0 < 2600) requestAnimationFrame(draw); else c.remove();
  };
  requestAnimationFrame(draw);
}

/** Float a "+150" style label up from an element. */
export function floatText(anchor, text) {
  if (reducedMotion()) return;
  const r = anchor.getBoundingClientRect();
  const f = document.createElement("div");
  f.className = "float-text";
  f.textContent = text;
  f.style.left = r.left + r.width / 2 + "px";
  f.style.top = r.top + "px";
  document.body.append(f);
  setTimeout(() => f.remove(), 1400);
}

// ---------- sounds (synthesized, no audio files) ----------
let ctx = null;
let muted = false;
try { muted = localStorage.getItem("owpa.muted") === "true"; } catch {}
export const isMuted = () => muted;
export function setMuted(m) { muted = m; try { localStorage.setItem("owpa.muted", m); } catch {} }
// Master volume, 0 to 1, saved in localStorage. 0.8 matches the old fixed level.
let volume = 0.8, masterGain = null;
try { const v = parseFloat(localStorage.getItem("owpa.volume")); if (v >= 0 && v <= 1) volume = v; } catch {}
export const getVolume = () => volume;
export function setVolume(v) {
  volume = Math.max(0, Math.min(1, v));
  try { localStorage.setItem("owpa.volume", volume); } catch {}
  if (masterGain) masterGain.gain.setTargetAtTime(volume * 1.125, masterGain.context.currentTime, 0.02);
}

function audio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}
let bus = null;
// Master bus: gentle low-pass + a short "small room" reverb so sounds feel like they happen in a real space.
function out() {
  const a = audio();
  if (bus) return bus;
  const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 5200; lp.Q.value = 0.3;
  const master = a.createGain(); master.gain.value = volume * 1.125; masterGain = master;
  const verb = a.createConvolver();
  const len = Math.floor(a.sampleRate * 0.9), ir = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  verb.buffer = ir;
  const wet = a.createGain(); wet.gain.value = 0.18;
  lp.connect(master); lp.connect(verb).connect(wet).connect(master);
  master.connect(a.destination);
  return (bus = lp);
}
const vary = (x, amt) => x * (1 + (Math.random() * 2 - 1) * amt); // tiny human variation so repeats never sound identical

// Plucked string (Karplus-Strong): sounds like a kalimba / nylon guitar instead of a synth beep.
const plucks = new Map();
function pluckBuffer(freq, bright) {
  const a = audio(), key = Math.round(freq) + "|" + bright;
  if (plucks.has(key)) return plucks.get(key);
  const sr = a.sampleRate, dur = 1.6, n = Math.floor(sr * dur), period = Math.round(sr / freq);
  const buf = a.createBuffer(1, n, sr), d = buf.getChannelData(0);
  const ring = new Float32Array(period);
  // Excite with soft, low-passed noise (a thumb, not a pick).
  let prev = 0;
  for (let i = 0; i < period; i++) { prev = prev + bright * ((Math.random() * 2 - 1) - prev); ring[i] = prev; }
  let idx = 0;
  const decay = 0.996;
  for (let i = 0; i < n; i++) {
    const nxt = (idx + 1) % period;
    const v = ring[idx];
    ring[idx] = decay * 0.5 * (v + ring[nxt]);
    d[i] = v;
    idx = nxt;
  }
  // gentle fade-in to kill the click
  for (let i = 0; i < 64; i++) d[i] *= i / 64;
  plucks.set(key, buf);
  return buf;
}
function pluck(freq, { at = 0, vol = 0.3, bright = 0.35, pan = 0 } = {}) {
  const a = audio(), t = a.currentTime + at;
  const src = a.createBufferSource(); src.buffer = pluckBuffer(freq, bright);
  src.playbackRate.value = vary(1, 0.006);
  const g = a.createGain(); g.gain.value = vary(vol, 0.12);
  const p = a.createStereoPanner ? a.createStereoPanner() : null;
  if (p) { p.pan.value = pan; src.connect(g).connect(p).connect(out()); } else src.connect(g).connect(out());
  src.start(t);
}
// Wood block tick: short noise burst through two resonant filters.
function wood(freq = 900, { at = 0, vol = 0.22 } = {}) {
  const a = audio(), t = a.currentTime + at, dur = 0.09;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (a.sampleRate * 0.006));
  const src = a.createBufferSource(); src.buffer = buf;
  const f1 = a.createBiquadFilter(); f1.type = "bandpass"; f1.frequency.value = vary(freq, 0.04); f1.Q.value = 18;
  const f2 = a.createBiquadFilter(); f2.type = "bandpass"; f2.frequency.value = vary(freq * 2.7, 0.04); f2.Q.value = 14;
  const g = a.createGain(); g.gain.value = vary(vol, 0.15) * 6;
  const g2 = a.createGain(); g2.gain.value = vary(vol, 0.15) * 2.5;
  src.connect(f1).connect(g).connect(out()); src.connect(f2).connect(g2).connect(out());
  src.start(t);
}
// Soft cloth / page swish.
function swish({ dur = 0.28, vol = 0.05 } = {}) {
  const a = audio(), t = a.currentTime;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) { const x = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin(Math.PI * x), 2); }
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 0.7;
  f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(2200, t + dur);
  const g = a.createGain(); g.gain.value = vary(vol, 0.2);
  src.connect(f).connect(g).connect(out());
  src.start(t);
}
// kept for the celebration: a soft bell made from a pluck an octave up
function tone(freq, { at = 0, vol = 0.05 } = {}) { pluck(freq, { at, vol: vol * 5, bright: 0.25 }); }

// F major pentatonic, mid register.
const N = { C3: 130.8, F3: 174.6, A3: 220, C4: 261.6, D4: 293.7, F4: 349.2, G4: 392, A4: 440, C5: 523.3, D5: 587.3 };
export const sfx = {
  click: () => !muted && wood(1100, { vol: 0.16 }),
  hover: () => {},
  open: () => !muted && swish(),
  select: () => { if (muted) return; pluck(N.F4, { vol: 0.22 }); pluck(N.C5, { at: 0.07, vol: 0.18, pan: 0.2 }); },
  tab: () => !muted && wood(780, { vol: 0.13 }),
  grade(g) {
    if (muted) return;
    if (g === "S" || g === "A") [N.F3, N.A3, N.C4, N.F4].forEach((f, i) => pluck(f * 2, { at: i * 0.075, vol: 0.24, pan: -0.3 + i * 0.2 }));
    else if (g === "B") [N.F4, N.A4].forEach((f, i) => pluck(f, { at: i * 0.09, vol: 0.24 }));
    else if (g === "C") pluck(N.D4, { vol: 0.24 });
    else [N.A3, N.F3].forEach((f, i) => pluck(f, { at: i * 0.14, vol: 0.26, bright: 0.2 }));
  },
  streak: () => { if (muted) return; [N.C5, N.D5, N.F4 * 2].forEach((f, i) => pluck(f, { at: 0.05 + i * 0.06, vol: 0.14, pan: 0.3 })); },
};

/** Big celebration for nailing the best pick in the daily: sun rays, a golden card and falling stars. */
export function perfectRead({ title = "Perfect read!", sub = "", portrait = null } = {}) {
  const o = document.createElement("div");
  o.className = "perfect" + (reducedMotion() ? " calm" : "");
  o.innerHTML = `<div class="pf-rays"></div><div class="pf-glow"></div><div class="pf-card"><div class="pf-ring"></div><div class="pf-port"></div><div class="pf-title"></div><div class="pf-sub"></div></div>`;
  o.querySelector(".pf-title").textContent = title;
  o.querySelector(".pf-sub").textContent = sub;
  if (portrait) o.querySelector(".pf-port").append(portrait);
  document.body.append(o);
  if (!muted) {
    const N = [349.2, 440, 523.3, 698.5, 880];
    N.forEach((f, i) => tone(f, { at: i * 0.09, dur: 1.4, vol: 0.05 }));
    [523.3, 659.3, 784].forEach((f) => tone(f, { at: 0.5, dur: 2.2, vol: 0.035, attack: 0.15 }));
  }
  let stop = false;
  if (!reducedMotion()) {
    const c = document.createElement("canvas");
    c.className = "pf-stars"; c.width = innerWidth; c.height = innerHeight;
    o.append(c);
    const ctx = c.getContext("2d");
    const stars = Array.from({ length: 70 }, () => ({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.8, v: 1.2 + Math.random() * 2.2, r: 4 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.06, tw: Math.random() * 6, c: ["#ffd97d", "#ffe9b8", "#ffb26b", "#fff4d6"][(Math.random() * 4) | 0] }));
    const star = (r) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); };
    const draw = (t) => {
      if (stop) return;
      ctx.clearRect(0, 0, c.width, c.height);
      for (const s of stars) {
        s.y += s.v; s.x += Math.sin((s.y + s.tw * 40) / 60) * 0.6; s.rot += s.vr;
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t / 180 + s.tw);
        ctx.shadowColor = s.c; ctx.shadowBlur = 12; ctx.fillStyle = s.c; star(s.r);
        ctx.restore();
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }
  const close = () => { if (o.classList.contains("out")) return; o.classList.add("out"); setTimeout(() => { stop = true; o.remove(); }, 600); };
  o.onclick = close;
  setTimeout(close, 3200);
}
