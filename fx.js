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

/** Crossfade the page backdrop to a map's palette. */
export function setBackdrop(mapId) {
  const [sky, horizon, light] = MAP_PALETTES[mapId] || ["#3a2a35", "#6b4a4f", "#ffb26b"];
  const layers = document.querySelectorAll(".backdrop");
  const [front, back] = layers[0].classList.contains("show") ? [layers[1], layers[0]] : [layers[0], layers[1]];
  front.style.background = `radial-gradient(ellipse 60% 45% at 75% 18%, ${light}cc, transparent 70%),
    radial-gradient(ellipse 80% 60% at 20% 85%, ${horizon}aa, transparent 70%),
    linear-gradient(170deg, ${sky} 0%, ${horizon} 70%, ${sky} 100%)`;
  front.classList.add("show");
  back.classList.remove("show");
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
  const draw = (t) => {
    ctx.clearRect(0, 0, c.width, c.height);
    for (const p of parts) {
      p.vy += 0.28; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.r / 1.6, 0, 7); ctx.fill(); } else ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
    if (t - t0 < 2600) requestAnimationFrame(draw); else c.remove();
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
