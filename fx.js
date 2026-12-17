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

function audio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}
let bus = null;
// Warm master bus: low-pass + soft feedback echo, so everything sounds muffled and roomy.
function out() {
  const a = audio();
  if (bus) return bus;
  const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800; lp.Q.value = 0.4;
  const master = a.createGain(); master.gain.value = 0.9;
  const dl = a.createDelay(); dl.delayTime.value = 0.13;
  const fb = a.createGain(); fb.gain.value = 0.22;
  const wet = a.createGain(); wet.gain.value = 0.25;
  lp.connect(master); lp.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(master);
  master.connect(a.destination);
  return (bus = lp);
}
// Soft mallet tone: sine fundamental + quiet octave, gentle attack, long rounded tail.
function tone(freq, { at = 0, dur = 0.35, vol = 0.08, slide = 0, attack = 0.02 } = {}) {
  const a = audio(), t = a.currentTime + at, dest = out();
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(dest);
  [[1, 1], [2, 0.18]].forEach(([m, v]) => {
    const o = a.createOscillator(), og = a.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(freq * m, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * m * slide, t + dur);
    og.gain.value = v; o.connect(og).connect(g);
    o.start(t); o.stop(t + dur + 0.05);
  });
}
// Soft paper/cloth rustle.
function rustle({ dur = 0.2, vol = 0.025 } = {}) {
  const a = audio(), t = a.currentTime;
  const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) { const x = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * x); }
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = "lowpass"; f.frequency.value = 900;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(out());
  src.start(t);
}

// Notes from a warm pentatonic scale (F major-ish, low register).
const N = { F3: 174.6, A3: 220, C4: 261.6, D4: 293.7, F4: 349.2, G4: 392, A4: 440, C5: 523.3 };
export const sfx = {
  click: () => !muted && tone(N.C4, { dur: 0.16, vol: 0.05, attack: 0.008 }),
  hover: () => {},
  open: () => !muted && rustle(),
  select: () => { if (muted) return; tone(N.F4, { dur: 0.4, vol: 0.06 }); tone(N.A4, { at: 0.09, dur: 0.5, vol: 0.05 }); },
  tab: () => !muted && tone(N.D4, { dur: 0.22, vol: 0.045, attack: 0.01 }),
  grade(g) {
    if (muted) return;
    if (g === "A") [N.F4, N.A4, N.C5].forEach((f, i) => tone(f, { at: i * 0.12, dur: 0.9, vol: 0.06 }));
    else if (g === "B") [N.F4, N.A4].forEach((f, i) => tone(f, { at: i * 0.13, dur: 0.7, vol: 0.06 }));
    else if (g === "C") tone(N.D4, { dur: 0.6, vol: 0.06 });
    else [N.A3, N.F3].forEach((f, i) => tone(f, { at: i * 0.16, dur: 0.8, vol: 0.07 }));
  },
  streak: () => { if (muted) return; [N.C5, N.A4, N.C5].forEach((f, i) => tone(f, { at: i * 0.1, dur: 0.6, vol: 0.035 })); },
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
