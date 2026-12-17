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
function tone(freq, { at = 0, dur = 0.18, type = "sine", vol = 0.12, slide = 0 } = {}) {
  const a = audio(), t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.05);
}
function noise({ dur = 0.25, vol = 0.05, from = 400, to = 2400 } = {}) {
  const a = audio(), t = a.currentTime;
  const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf; f.type = "bandpass"; f.Q.value = 1.2;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

export const sfx = {
  click: () => !muted && tone(660, { dur: 0.06, type: "triangle", vol: 0.06 }),
  hover: () => !muted && tone(1200, { dur: 0.03, type: "sine", vol: 0.015 }),
  open: () => !muted && noise({ dur: 0.22, vol: 0.05 }),
  select: () => { if (muted) return; tone(523, { dur: 0.12, type: "triangle" }); tone(784, { at: 0.07, dur: 0.18, type: "triangle" }); },
  tab: () => !muted && tone(440, { dur: 0.09, type: "sine", vol: 0.07, slide: 1.5 }),
  grade(g) {
    if (muted) return;
    if (g === "A") [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.08, dur: 0.35, type: "triangle", vol: 0.1 }));
    else if (g === "B") [523, 784].forEach((f, i) => tone(f, { at: i * 0.1, dur: 0.3, type: "triangle", vol: 0.1 }));
    else if (g === "C") tone(440, { dur: 0.3, type: "triangle", vol: 0.1 });
    else { tone(220, { dur: 0.45, type: "sine", vol: 0.14, slide: 0.6 }); tone(165, { at: 0.12, dur: 0.45, type: "sine", vol: 0.1, slide: 0.6 }); }
    noise({ dur: 0.18, vol: 0.06, from: 200, to: 120 });
  },
  streak: () => { if (muted) return; [880, 1175, 1568].forEach((f, i) => tone(f, { at: i * 0.06, dur: 0.25, type: "sine", vol: 0.06 })); },
};
