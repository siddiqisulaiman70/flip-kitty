/* Flip Kitty — a one-tap endless runner.
   Daycat by day, Nightbat by night. No assets, no dependencies. */
(() => {
'use strict';

/* ---------- constants ---------- */
const W = 480;
const H = 800;
const TAU = Math.PI * 2;
const FONT = 'ui-rounded, "SF Pro Rounded", "Trebuchet MS", "Segoe UI", sans-serif';

const CEIL_Y = 86;        // bottom edge of the ceiling strip
const FLOOR_Y = 714;      // top edge of the floor strip
const CAT_Y = FLOOR_Y - 24;
const BAT_Y = CEIL_Y + 24;
const PLAYER_X = 148;
const PLAYER_R = 18;
const COIN_R = 56;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const DPR = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = Math.round(W * DPR);
canvas.height = Math.round(H * DPR);
ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

/* ---------- helpers ---------- */
const rand = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

function hitCircle(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const r = a.r + b.r;
  return dx * dx + dy * dy <= r * r;
}

function circleRect(cx, cy, r, x, y, w, h) {
  const nx = clamp(cx, x, x + w);
  const ny = clamp(cy, y, y + h);
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
}

function rr(x, y, w, h, r) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
  },
};

/* ---------- colour ---------- */
function mix(a, b, t) {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

function mixA(a, b, t, alpha) {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgba(${r},${g},${bl},${alpha})`;
}

const DAY = {
  skyTop: [126, 200, 255],
  skyBot: [255, 242, 214],
  sun: [255, 209, 102],
  glow: [255, 226, 160],
  cloud: [255, 255, 255],
  far: [247, 217, 188],
  farWin: [255, 255, 255],
  near: [235, 184, 143],
  nearWin: [255, 244, 222],
  ceil: [214, 162, 122],
  ceilEdge: [186, 132, 96],
  ground: [246, 232, 203],
  groundEdge: [219, 188, 146],
  text: [43, 33, 64],
  accent: [46, 196, 182],
  coral: [255, 107, 107],
};

const NIGHT = {
  skyTop: [27, 16, 53],
  skyBot: [61, 30, 96],
  sun: [246, 241, 222],
  glow: [178, 160, 255],
  cloud: [126, 108, 184],
  far: [43, 28, 76],
  farWin: [255, 209, 102],
  near: [22, 15, 46],
  nearWin: [255, 209, 102],
  ceil: [28, 18, 54],
  ceilEdge: [92, 225, 230],
  ground: [36, 22, 64],
  groundEdge: [92, 225, 230],
  text: [240, 235, 255],
  accent: [255, 79, 163],
  coral: [255, 107, 107],
};

/* ---------- sizing ---------- */
function resize() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = Math.round(W * scale) + 'px';
  canvas.style.height = Math.round(H * scale) + 'px';
}
window.addEventListener('resize', resize);
resize();

function toGame(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * (W / rect.width),
    y: (ev.clientY - rect.top) * (H / rect.height),
  };
}

/* ---------- sound ---------- */
const Sound = (() => {
  let ac = null;
  let muted = store.get('fk_muted', false);

  function ensure() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
    } catch {
      ac = null;
    }
    return ac;
  }

  function tone(freq, freq2, type, dur, vol, delay) {
    if (muted) return;
    const a = ensure();
    if (!a) return;
    const t0 = a.currentTime + (delay || 0);
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (freq2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq2), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(a.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  const sfx = {
    flip: () => { tone(300, 860, 'sine', 0.16, 0.035); tone(140, 70, 'triangle', 0.14, 0.025); },
    land: () => tone(140, 70, 'triangle', 0.08, 0.03),
    coin: (combo) => {
      const base = 680 + Math.min(14, combo) * 26;
      tone(base, base * 1.5, 'sine', 0.09, 0.03);
      tone(base * 1.5, base * 2, 'sine', 0.08, 0.014, 0.045);
    },
    hit: () => { tone(200, 55, 'sawtooth', 0.25, 0.06); tone(90, 45, 'triangle', 0.3, 0.04); },
    shield: () => tone(280, 920, 'sine', 0.22, 0.045),
    power: () => { tone(520, 660, 'sine', 0.1, 0.035); tone(660, 880, 'sine', 0.1, 0.03, 0.08); tone(880, 1200, 'sine', 0.12, 0.025, 0.16); },
    start: () => { tone(520, 780, 'sine', 0.12, 0.04); tone(780, 1040, 'sine', 0.14, 0.03, 0.1); },
    over: () => { tone(360, 240, 'sine', 0.3, 0.05); tone(240, 120, 'triangle', 0.5, 0.045, 0.18); },
    click: () => tone(600, 760, 'sine', 0.05, 0.02),
  };

  return {
    ensure,
    sfx,
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      store.set('fk_muted', muted);
      if (!muted) { ensure(); tone(880, 1180, 'sine', 0.08, 0.03); }
      return muted;
    },
  };
})();

/* ---------- content config ---------- */
const OBSTACLE = {
  crate:   { w: 44, h: 52 },
  barrier: { w: 68, h: 38 },
  bin:     { w: 38, h: 58 },
  pipe:    { w: 64, h: 44 },
  sign:    { w: 46, h: 66 },
  ac:      { w: 58, h: 42 },
};

const PATTERNS = [
  /* tier 0 — learn the flip */
  { tier: 0, len: 640, obs: [{ side: 'floor', type: 'crate', off: 170 }], coins: [{ side: 'ceiling', off: 60, n: 5, arc: 12 }] },
  { tier: 0, len: 640, obs: [{ side: 'ceiling', type: 'pipe', off: 170 }], coins: [{ side: 'floor', off: 60, n: 5, arc: 12 }] },
  { tier: 0, len: 800, obs: [{ side: 'floor', type: 'barrier', off: 150 }, { side: 'ceiling', type: 'sign', off: 540 }], coins: [{ side: 'ceiling', off: 70, n: 4, arc: 10 }, { side: 'floor', off: 580, n: 4, arc: 10 }] },
  { tier: 0, len: 560, obs: [], coins: [{ side: 'floor', off: 80, n: 4, arc: 16 }, { side: 'ceiling', off: 320, n: 4, arc: 16 }], rest: true },

  /* tier 1 — same-side pairs */
  { tier: 1, len: 740, obs: [{ side: 'floor', type: 'crate', off: 140 }, { side: 'floor', type: 'bin', off: 400 }], coins: [{ side: 'ceiling', off: 60, n: 7, arc: 14 }] },
  { tier: 1, len: 740, obs: [{ side: 'ceiling', type: 'pipe', off: 140 }, { side: 'ceiling', type: 'ac', off: 400 }], coins: [{ side: 'floor', off: 60, n: 7, arc: 14 }] },
  { tier: 1, len: 860, obs: [{ side: 'floor', type: 'crate', off: 120 }, { side: 'ceiling', type: 'pipe', off: 450 }, { side: 'floor', type: 'barrier', off: 760 }], coins: [{ side: 'ceiling', off: 60, n: 4, arc: 10 }, { side: 'floor', off: 520, n: 4, arc: 10 }] },
  { tier: 1, len: 860, obs: [{ side: 'ceiling', type: 'sign', off: 120 }, { side: 'floor', type: 'bin', off: 450 }, { side: 'ceiling', type: 'ac', off: 760 }], coins: [{ side: 'floor', off: 60, n: 4, arc: 10 }, { side: 'ceiling', off: 520, n: 4, arc: 10 }] },

  /* tier 2 — rhythm changes */
  { tier: 2, len: 940, obs: [{ side: 'floor', type: 'barrier', off: 100 }, { side: 'ceiling', type: 'sign', off: 450 }, { side: 'ceiling', type: 'ac', off: 780 }], coins: [{ side: 'ceiling', off: 60, n: 5, arc: 12 }, { side: 'floor', off: 540, n: 3, arc: 8 }] },
  { tier: 2, len: 940, obs: [{ side: 'ceiling', type: 'pipe', off: 100 }, { side: 'floor', type: 'crate', off: 450 }, { side: 'floor', type: 'bin', off: 780 }], coins: [{ side: 'floor', off: 60, n: 5, arc: 12 }, { side: 'ceiling', off: 540, n: 3, arc: 8 }] },
  { tier: 2, len: 1020, obs: [{ side: 'floor', type: 'crate', off: 100 }, { side: 'ceiling', type: 'ac', off: 430 }, { side: 'floor', type: 'barrier', off: 760 }, { side: 'ceiling', type: 'pipe', off: 990 }], coins: [{ side: 'ceiling', off: 50, n: 4, arc: 10 }, { side: 'floor', off: 480, n: 4, arc: 10 }, { side: 'ceiling', off: 810, n: 3, arc: 8 }] },
];

/* ---------- game state ---------- */
const G = {
  state: 'menu',
  mood: 0,
  moodTarget: 0,
  menuT: 0,
  score: 0,
  best: store.get('fk_best', 0),
  coinCount: 0,
  hearts: 3,
  distance: 0,
  speed: 300,
  worldX: 0,
  spawnX: 1300,
  nextPowerX: 2600,
  sinceRest: 0,
  player: null,
  obstacles: [],
  pickups: [],
  powerups: [],
  parts: [],
  rings: [],
  texts: [],
  combo: 0,
  comboT: 0,
  mult: 1,
  shield: false,
  magnetT: 0,
  slowT: 0,
  shake: 0,
  flash: 0,
  overT: 0,
  newBest: false,
  tutorialT: 0,
  firstFlip: false,
};

let time = 0;
const keys = new Set();

/* ---------- layout ---------- */
const BTN = {
  pause: { x: W - 96, y: 14, w: 38, h: 38 },
  mute:  { x: W - 50, y: 14, w: 38, h: 38 },
};
const START_BTN = { x: W / 2 - 92, y: 512, w: 184, h: 56 };
const RETRY_BTN = { x: W / 2 - 104, y: 524, w: 208, h: 56 };

const inRect = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/* ---------- input ---------- */
function unlockAudio() {
  Sound.ensure();
}

canvas.addEventListener('pointerdown', (ev) => {
  ev.preventDefault();
  unlockAudio();
  const pos = toGame(ev);

  if (inRect(BTN.mute, pos)) {
    Sound.toggle();
    return;
  }

  if (G.state === 'playing') {
    if (inRect(BTN.pause, pos)) {
      G.state = 'paused';
      return;
    }
    flip();
    return;
  }

  if (G.state === 'paused') {
    G.state = 'playing';
    return;
  }

  if (G.state === 'menu') {
    startGame();
    return;
  }

  if (G.state === 'gameover' && (G.overT > 0.65 || inRect(RETRY_BTN, pos))) {
    startGame();
  }
}, { passive: false });

canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

window.addEventListener('keydown', (ev) => {
  const code = ev.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
    ev.preventDefault();
  }
  if (ev.repeat) return;
  keys.add(code);
  unlockAudio();

  if (code === 'KeyM') {
    Sound.toggle();
    return;
  }
  if (code === 'KeyP' || code === 'Escape') {
    if (G.state === 'playing') G.state = 'paused';
    else if (G.state === 'paused') G.state = 'playing';
    return;
  }

  const action = code === 'Space' || code === 'ArrowUp' || code === 'KeyW' || code === 'Enter';
  if (!action) return;

  if (G.state === 'menu') {
    startGame();
  } else if (G.state === 'playing') {
    flip();
  } else if (G.state === 'paused') {
    G.state = 'playing';
  } else if (G.state === 'gameover' && G.overT > 0.65) {
    startGame();
  }
});

window.addEventListener('keyup', (ev) => keys.delete(ev.code));

window.addEventListener('blur', () => {
  keys.clear();
  if (G.state === 'playing') G.state = 'paused';
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && G.state === 'playing') G.state = 'paused';
});

/* ---------- ambient world ---------- */
const skyStars = [];
for (let i = 0; i < 70; i++) {
  skyStars.push({
    x: rand(0, W),
    y: rand(20, 330),
    r: rand(0.6, 1.8),
    tw: rand(0.8, 2.6),
    ph: rand(0, TAU),
  });
}

const clouds = [];
for (let i = 0; i < 4; i++) {
  clouds.push({
    x: rand(0, W + 240),
    y: rand(80, 265),
    s: rand(0.7, 1.25),
    spd: rand(3, 9),
    a: rand(0.35, 0.6),
  });
}

const CITY_SPAN = 2400;

function makeCity(span, minW, maxW, minH, maxH, cellW, cellH) {
  const buildings = [];
  let x = 0;
  while (x < span) {
    const w = randInt(minW, maxW);
    const h = randInt(minH, maxH);
    const windows = [];
    const cols = Math.max(1, Math.floor((w - 14) / cellW));
    const rows = Math.max(1, Math.floor((h - 16) / cellH));
    const ox = (w - (cols * cellW - 4)) / 2;
    for (let cx = 0; cx < cols; cx++) {
      for (let cy = 0; cy < rows; cy++) {
        if (Math.random() < 0.52) {
          windows.push({
            x: ox + cx * cellW,
            y: 10 + cy * cellH,
            w: cellW - 7,
            h: cellH - 11,
          });
        }
      }
    }
    buildings.push({ x, w, h, windows, antenna: Math.random() < 0.25 });
    x += w + randInt(5, 24);
  }
  return buildings;
}

const farCity = makeCity(CITY_SPAN, 66, 124, 58, 168, 15, 19);
const nearCity = makeCity(CITY_SPAN, 92, 168, 116, 244, 17, 21);

/* ---------- particles / effects ---------- */
function addParticle(x, y, vx, vy, size, color, life, gravity) {
  G.parts.push({ x, y, vx, vy, size, color, life, maxLife: life, gravity: gravity || 0 });
}

function addBurst(x, y, count, color, speed) {
  for (let i = 0; i < count; i++) {
    const a = rand(0, TAU);
    const sp = rand(speed * 0.25, speed);
    addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(2, 5), color, rand(0.3, 0.75), 420);
  }
}

function addRing(x, y, color, maxR) {
  G.rings.push({ x, y, color, maxR, life: 0.4, maxLife: 0.4 });
}

function addText(x, y, text, color, size) {
  G.texts.push({ x, y, text, color, size: size || 15, life: 0.9, maxLife: 0.9 });
}

function updateFx(dt) {
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i];
    p.life -= dt;
    if (p.life <= 0) {
      G.parts.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.vx *= 1 - Math.min(1, dt * 1.4);
  }
  for (let i = G.rings.length - 1; i >= 0; i--) {
    G.rings[i].life -= dt;
    if (G.rings[i].life <= 0) G.rings.splice(i, 1);
  }
  for (let i = G.texts.length - 1; i >= 0; i--) {
    const t = G.texts[i];
    t.life -= dt;
    if (t.life <= 0) G.texts.splice(i, 1);
    else t.y -= 34 * dt;
  }
  G.shake = Math.max(0, G.shake - dt * 2.4);
  G.flash = Math.max(0, G.flash - dt * 2.6);
}

/* ---------- flow ---------- */
function resetWorld() {
  G.score = 0;
  G.coinCount = 0;
  G.hearts = 3;
  G.distance = 0;
  G.speed = 295;
  G.worldX = 0;
  G.spawnX = 880;
  G.nextPowerX = 2500;
  G.combo = 0;
  G.comboT = 0;
  G.mult = 1;
  G.shield = false;
  G.magnetT = 0;
  G.slowT = 0;
  G.shake = 0;
  G.flash = 0;
  G.overT = 0;
  G.newBest = false;
  G.tutorialT = G.best > 0 ? 2.4 : 5;
  G.firstFlip = false;
  G.lastPattern = null;
  G.obstacles.length = 0;
  G.pickups.length = 0;
  G.powerups.length = 0;
  G.parts.length = 0;
  G.rings.length = 0;
  G.texts.length = 0;
  G.player = {
    x: PLAYER_X,
    y: CAT_Y,
    side: 0,
    fromSide: 0,
    fromY: CAT_Y,
    toY: CAT_Y,
    flipT: 1,
    flipping: false,
    rot: 0,
    rotDir: 0,
    squash: 0,
    invuln: 0,
    dead: false,
  };
}

function startGame() {
  resetWorld();
  G.state = 'playing';
  G.moodTarget = 0;
  Sound.sfx.start();
}

function gameOver() {
  if (G.state !== 'playing') return;
  const final = Math.floor(G.score);
  G.newBest = final > G.best;
  G.best = Math.max(G.best, final);
  store.set('fk_best', G.best);
  G.state = 'gameover';
  G.overT = 0;
  G.shake = 1.3;
  G.flash = 1;
  Sound.sfx.over();
  if (G.player) {
    G.player.dead = true;
    addBurst(G.player.x, G.player.y, 26, '#ffd166', 320);
    addBurst(G.player.x, G.player.y, 12, '#ff6b6b', 200);
  }
}

function flip() {
  if (G.state !== 'playing' || !G.player) return;
  const p = G.player;
  if (p.flipping) return;
  p.fromSide = p.side;
  p.side = p.side === 0 ? 1 : 0;
  p.fromY = p.y;
  p.toY = p.side === 0 ? CAT_Y : BAT_Y;
  p.flipT = 0;
  p.flipping = true;
  p.midBurst = false;
  p.rotDir = p.side === 1 ? -1 : 1;
  p.squash = -0.7;
  G.moodTarget = p.side;
  if (!G.firstFlip) {
    G.firstFlip = true;
    const ty = p.fromSide === 0 ? CAT_Y - 70 : BAT_Y + 70;
    addText(p.x, ty, p.side === 1 ? 'NIGHTBAT!' : 'DAYCAT!', p.side === 1 ? '#b9a6ff' : '#ffd166', 16);
  }
  Sound.sfx.flip();
  addBurst(p.x, p.y, 8, p.side === 1 ? '#b9a6ff' : '#ffd166', 130);
}

/* ---------- spawning ---------- */
function currentTier() {
  if (G.distance > 4200) return 2;
  if (G.distance > 1600) return 1;
  return 0;
}

function spawnPattern() {
  let tier = currentTier();
  if (tier > 0 && Math.random() < 0.22) tier--;
  const pool = PATTERNS.filter((p) => p.tier === tier);
  let pat = pool[randInt(0, pool.length - 1)];
  if (pat === G.lastPattern && pool.length > 1) {
    pat = pool[(pool.indexOf(pat) + 1) % pool.length];
  }
  G.lastPattern = pat;
  const base = G.spawnX;

  for (const o of pat.obs) {
    const def = OBSTACLE[o.type];
    G.obstacles.push({
      wx: base + o.off,
      y: o.side === 'floor' ? FLOOR_Y - def.h : CEIL_Y,
      w: def.w,
      h: def.h,
      side: o.side,
      type: o.type,
      passed: false,
    });
  }

  for (const c of pat.coins) {
    for (let i = 0; i < c.n; i++) {
      const t = c.n > 1 ? i / (c.n - 1) : 0.5;
      const arc = Math.sin(t * Math.PI) * c.arc;
      G.pickups.push({
        wx: base + c.off + i * 40,
        y: c.side === 'floor' ? CAT_Y - 14 - arc : BAT_Y + 14 + arc,
        phase: rand(0, TAU),
      });
    }
  }

  G.spawnX = base + pat.len + rand(40, 140);
}

function spawnPowerup() {
  const roll = Math.random();
  let kind;
  if (G.hearts < 3 && roll < 0.3) kind = 'heart';
  else if (roll < 0.55) kind = 'shield';
  else if (roll < 0.8) kind = 'magnet';
  else kind = 'slow';

  const side = Math.random() < 0.5 ? 'floor' : 'ceiling';
  let wx = G.nextPowerX;
  for (let k = 0; k < 8; k++) {
    let clash = false;
    for (const o of G.obstacles) {
      if (wx + 60 > o.wx && wx - 80 < o.wx + o.w) {
        clash = true;
        break;
      }
    }
    if (!clash) break;
    wx += 150;
  }

  G.powerups.push({
    wx,
    y: side === 'floor' ? CAT_Y - 6 : BAT_Y + 6,
    kind,
    side,
    phase: rand(0, TAU),
  });
  G.nextPowerX = wx + rand(2300, 3400);
}

/* ---------- update ---------- */
function easeMood(dt) {
  G.mood += (G.moodTarget - G.mood) * Math.min(1, dt * 3.2);
}

function update(dt) {
  time += dt;

  if (G.state === 'paused') return;

  updateFx(dt);

  if (G.state === 'menu') {
    G.moodTarget = 0.5 + 0.5 * Math.sin(time * 0.55);
    easeMood(dt);
    return;
  }

  if (G.state === 'gameover') {
    G.overT += dt;
    easeMood(dt);
    return;
  }

  const p = G.player;
  if (!p) return;

  easeMood(dt);

  const targetSpeed = Math.min(560, 295 + G.distance * 0.03);
  G.speed += (targetSpeed - G.speed) * Math.min(1, dt * 1.6);
  const spd = G.speed * (G.slowT > 0 ? 0.56 : 1);
  G.distance += spd * dt;
  G.worldX += spd * dt;
  G.score += spd * dt * 0.05;

  p.invuln = Math.max(0, p.invuln - dt);
  G.magnetT = Math.max(0, G.magnetT - dt);
  G.slowT = Math.max(0, G.slowT - dt);
  G.tutorialT = Math.max(0, G.tutorialT - dt);
  if (G.comboT > 0) {
    G.comboT -= dt;
    if (G.comboT <= 0) {
      G.combo = 0;
      G.mult = 1;
    }
  }

  if (p.flipping) {
    p.flipT = Math.min(1, p.flipT + dt / 0.24);
    const e = easeOut(p.flipT);
    p.y = lerp(p.fromY, p.toY, e);
    p.rot = p.rotDir * TAU * e;
    if (p.flipT >= 0.5 && !p.midBurst) {
      p.midBurst = true;
      addBurst(p.x, p.y, 6, '#ffffff', 90);
    }
    if (p.flipT >= 1) {
      p.flipping = false;
      p.rot = 0;
      p.midBurst = false;
      p.squash = 0.8;
      Sound.sfx.land();
      addRing(p.x, p.y, p.side ? '#b9a6ff' : '#ffd166', 34);
    }
  } else {
    p.rot = 0;
    p.y = p.side === 0 ? CAT_Y : BAT_Y;
  }
  p.squash += (0 - p.squash) * Math.min(1, dt * 9);

  if (Math.random() < dt * 10) {
    const cy = p.y + (p.side === 0 ? 18 : -18);
    addParticle(
      p.x - rand(6, 18),
      cy,
      rand(-40, -12),
      rand(-8, 6),
      rand(1.5, 3),
      p.side === 0 ? 'rgba(255,236,200,.55)' : 'rgba(185,166,255,.6)',
      rand(0.2, 0.45)
    );
  }

  while (G.spawnX < G.worldX + W + 340) spawnPattern();
  if (G.nextPowerX < G.worldX + W + 120) spawnPowerup();

  updateObstacles(p);
  updatePickups(dt, p);
  updatePowerups(p);
}

function updateObstacles(p) {
  for (let i = G.obstacles.length - 1; i >= 0; i--) {
    const o = G.obstacles[i];
    const sx = o.wx - G.worldX;

    if (sx + o.w < -120) {
      G.obstacles.splice(i, 1);
      continue;
    }

    if (p.invuln <= 0 && circleRect(p.x, p.y, PLAYER_R - 3, sx + 3, o.y + 3, o.w - 6, o.h - 6)) {
      hitObstacle(o, sx);
      G.obstacles.splice(i, 1);
      continue;
    }

    if (!o.passed && sx + o.w < p.x - 2) {
      o.passed = true;
      const nx = clamp(p.x, sx, sx + o.w);
      const ny = clamp(p.y, o.y, o.y + o.h);
      if (Math.hypot(p.x - nx, p.y - ny) < 44) {
        G.score += 25;
        addText(p.x, p.y + (p.side === 1 ? 52 : -52), 'NEAR MISS +25', '#ffd166', 13);
        addBurst(p.x - 10, p.y, 5, '#ffd166', 90);
      }
    }
  }
}

function hitObstacle(o, sx) {
  const p = G.player;
  addBurst(sx + o.w / 2, o.y + o.h / 2, 12, '#ffcf7a', 220);

  if (G.shield) {
    G.shield = false;
    p.invuln = 1;
    G.shake = Math.max(G.shake, 0.55);
    addRing(p.x, p.y, '#5ee7ff', 70);
    addText(p.x, p.y + (p.side === 1 ? 56 : -56), 'SHIELD!', '#5ee7ff', 16);
    Sound.sfx.shield();
    return;
  }

  G.hearts--;
  G.combo = 0;
  G.mult = 1;
  G.comboT = 0;
  p.invuln = 1.4;
  G.shake = 1;
  G.flash = 0.9;
  addText(p.x, p.y + (p.side === 1 ? 56 : -56), '-1 LIFE', '#ff6b6b', 16);
  addBurst(p.x, p.y, 14, '#ff6b6b', 260);
  Sound.sfx.hit();
  if (G.hearts <= 0) gameOver();
}

function updatePickups(dt, p) {
  const magnet = G.magnetT > 0;
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const c = G.pickups[i];
    let sx = c.wx - G.worldX;
    if (sx < -60) {
      G.pickups.splice(i, 1);
      continue;
    }

    if (magnet) {
      const dx = p.x - sx;
      const dy = p.y - c.y;
      const d = Math.hypot(dx, dy);
      if (d > 6 && d < 260) {
        const pull = Math.min(d, 620 * dt);
        c.wx += (dx / d) * pull;
        c.y += (dy / d) * pull;
        sx = c.wx - G.worldX;
      }
    }

    const bob = Math.sin(time * 3 + c.phase) * 4;
    const dx = p.x - sx;
    const dy = p.y - (c.y + bob);
    if (dx * dx + dy * dy < 42 * 42) {
      collectCoin(sx, c.y);
      G.pickups.splice(i, 1);
    }
  }
}

function collectCoin(x, y) {
  G.combo++;
  G.comboT = 2.6;
  G.mult = 1 + Math.min(4, Math.floor(G.combo / 5));
  G.coinCount++;
  const gain = 10 * G.mult;
  G.score += gain;
  Sound.sfx.coin(G.combo);
  addBurst(x, y, 7, '#ffd166', 140);
  addRing(x, y, '#ffe08a', 30);
  addText(x, y + (G.player.side === 1 ? 22 : -18), '+' + gain, '#ffd166', 13);
}

function updatePowerups(p) {
  for (let i = G.powerups.length - 1; i >= 0; i--) {
    const q = G.powerups[i];
    const sx = q.wx - G.worldX;
    if (sx < -80) {
      G.powerups.splice(i, 1);
      continue;
    }
    const dx = p.x - sx;
    const dy = p.y - (q.y + Math.sin(time * 3 + q.phase) * 4);
    if (dx * dx + dy * dy < 43 * 43) {
      collectPowerup(q, sx);
      G.powerups.splice(i, 1);
    }
  }
}

function collectPowerup(q, sx) {
  const p = G.player;
  let label = '';
  let color = '#fff';

  if (q.kind === 'shield') {
    G.shield = true;
    label = 'SHIELD UP';
    color = '#5ee7ff';
    Sound.sfx.shield();
  } else if (q.kind === 'magnet') {
    G.magnetT = 8;
    label = 'MAGNET 8s';
    color = '#ff6b9d';
    Sound.sfx.power();
  } else if (q.kind === 'slow') {
    G.slowT = 4;
    label = 'SLOW-MO 4s';
    color = '#b9a6ff';
    Sound.sfx.power();
  } else {
    G.hearts = Math.min(3, G.hearts + 1);
    label = '+1 LIFE';
    color = '#ff6b6b';
    Sound.sfx.power();
  }

  G.score += 50;
  addText(p.x, p.y + (p.side === 1 ? 58 : -58), label, color, 16);
  addRing(sx, q.y, color, 54);
  addBurst(sx, q.y, 10, color, 170);
}

/* ---------- drawing helpers ---------- */
function ellipsePath(x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
}

function dot(x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

function font(size, weight) {
  ctx.font = (weight || '800') + ' ' + size + 'px ' + FONT;
}

function fmt(n) {
  return Math.floor(n).toLocaleString('en-US');
}

function mixArr(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

/* ---------- background ---------- */
function drawBackground() {
  const m = G.mood;

  const sky = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  sky.addColorStop(0, mix(DAY.skyTop, NIGHT.skyTop, m));
  sky.addColorStop(0.62, mix(mixArr(DAY.skyTop, DAY.skyBot, 0.62), mixArr(NIGHT.skyTop, NIGHT.skyBot, 0.62), m));
  sky.addColorStop(1, mix(DAY.skyBot, NIGHT.skyBot, m));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  if (m > 0.04) {
    for (const s of skyStars) {
      const a = m * (0.35 + 0.65 * Math.abs(Math.sin(time * s.tw + s.ph)));
      ctx.fillStyle = 'rgba(235,240,255,' + a.toFixed(3) + ')';
      dot(s.x, s.y, s.r);
      ctx.fill();
    }
  }

  drawSunMoon(m);
  drawClouds(m);
  drawCityLayer(farCity, 0.12, FLOOR_Y + 6, DAY.far, NIGHT.far, DAY.farWin, NIGHT.farWin, m, 0.55);
  drawCityLayer(nearCity, 0.3, FLOOR_Y + 12, DAY.near, NIGHT.near, DAY.nearWin, NIGHT.nearWin, m, 0.85);
  drawCeiling(m);
  drawFloor(m);
}

function drawSunMoon(m) {
  const x = W - 84;
  const y = 132;

  if (m < 0.98) {
    ctx.save();
    ctx.globalAlpha = 1 - m;
    const g = ctx.createRadialGradient(x, y, 10, x, y, 92);
    g.addColorStop(0, 'rgba(255,226,160,.75)');
    g.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 100, y - 100, 200, 200);
    ctx.fillStyle = mix(DAY.sun, NIGHT.sun, 0);
    dot(x, y, 30);
    ctx.fill();
    ctx.restore();
  }

  if (m > 0.02) {
    ctx.save();
    ctx.globalAlpha = m;
    const g = ctx.createRadialGradient(x, y, 8, x, y, 90);
    g.addColorStop(0, 'rgba(178,160,255,.55)');
    g.addColorStop(1, 'rgba(178,160,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 100, y - 100, 200, 200);
    ctx.fillStyle = mix(DAY.sun, NIGHT.sun, 1);
    dot(x, y, 28);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,110,160,.25)';
    dot(x - 8, y - 6, 6);
    ctx.fill();
    dot(x + 9, y + 7, 4);
    ctx.fill();
    dot(x + 4, y - 12, 3);
    ctx.fill();
    ctx.restore();
  }
}

function drawClouds(m) {
  const span = W + 280;
  const col = mix(DAY.cloud, NIGHT.cloud, m);
  for (const c of clouds) {
    let x = (c.x - time * c.spd - G.worldX * 0.04) % span;
    if (x < -140) x += span;
    const y = c.y;
    ctx.save();
    ctx.globalAlpha = c.a * (0.55 + 0.45 * (1 - m));
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(x, y, 46 * c.s, 18 * c.s, 0, 0, TAU);
    ctx.ellipse(x - 26 * c.s, y + 4 * c.s, 24 * c.s, 13 * c.s, 0, 0, TAU);
    ctx.ellipse(x + 28 * c.s, y + 6 * c.s, 22 * c.s, 12 * c.s, 0, 0, TAU);
    ctx.ellipse(x + 2 * c.s, y - 12 * c.s, 22 * c.s, 14 * c.s, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawCityLayer(list, factor, baseY, dayCol, nightCol, dayWin, nightWin, m, winAlpha) {
  const off = (G.worldX * factor) % CITY_SPAN;
  const color = mix(dayCol, nightCol, m);
  const win = mix(dayWin, nightWin, m);

  for (let pass = 0; pass < 2; pass++) {
    const shift = pass * CITY_SPAN;
    for (const b of list) {
      const x = b.x - off + shift;
      if (x > W + 20 || x + b.w < -20) continue;
      const y = baseY - b.h;

      ctx.fillStyle = color;
      ctx.fillRect(x, y, b.w, b.h + 6);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(x - 2, y, b.w + 4, 4);

      ctx.globalAlpha = winAlpha * (0.55 + 0.45 * m);
      ctx.fillStyle = win;
      for (const w of b.windows) {
        ctx.fillRect(x + w.x, y + w.y, w.w, w.h);
      }
      ctx.globalAlpha = 1;

      if (b.antenna) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + b.w * 0.5, y);
        ctx.lineTo(x + b.w * 0.5, y - 14);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,90,120,' + (0.25 + 0.7 * m).toFixed(3) + ')';
        dot(x + b.w * 0.5, y - 15, 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawCeiling(m) {
  ctx.fillStyle = mix(DAY.ceil, NIGHT.ceil, m);
  ctx.fillRect(0, 0, W, CEIL_Y);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, CEIL_Y);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,.045)';
  ctx.lineWidth = 2;
  const shift = (G.worldX * 0.9) % 26;
  for (let x = -CEIL_Y - 26; x < W + 26; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x - shift, CEIL_Y);
    ctx.lineTo(x - shift + CEIL_Y, 0);
    ctx.stroke();
  }
  ctx.restore();

  const vshift = (G.worldX * 0.8) % 170;
  ctx.fillStyle = m > 0.5 ? 'rgba(8,6,20,.28)' : 'rgba(80,48,28,.14)';
  for (let x = -vshift; x < W + 170; x += 170) {
    rr(x, CEIL_Y - 26, 42, 10, 4);
    ctx.fill();
  }

  ctx.fillStyle = mix(DAY.ceilEdge, NIGHT.ceilEdge, m);
  ctx.fillRect(0, CEIL_Y - 5, W, 5);

  if (m > 0.15) {
    ctx.save();
    ctx.globalAlpha = m * 0.85;
    ctx.strokeStyle = mix(DAY.ceilEdge, NIGHT.ceilEdge, m);
    ctx.shadowColor = '#5ce1e6';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, CEIL_Y);
    ctx.lineTo(W, CEIL_Y);
    ctx.stroke();
    ctx.restore();
  }
}

function drawFloor(m) {
  const g = ctx.createLinearGradient(0, FLOOR_Y, 0, H);
  g.addColorStop(0, mix(DAY.groundEdge, NIGHT.groundEdge, m));
  g.addColorStop(0.12, mix(DAY.ground, NIGHT.ground, m));
  g.addColorStop(1, mix(mixArr(DAY.ground, [214, 190, 160], 0.5), mixArr(NIGHT.ground, [12, 8, 26], 0.5), m));
  ctx.fillStyle = g;
  ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);

  const shift = G.worldX % 88;
  ctx.strokeStyle = m > 0.5 ? 'rgba(160,220,255,.06)' : 'rgba(120,80,45,.12)';
  ctx.lineWidth = 2;
  for (let x = -shift; x < W + 88; x += 88) {
    ctx.beginPath();
    ctx.moveTo(x, FLOOR_Y + 10);
    ctx.lineTo(x - 14, H);
    ctx.stroke();
  }

  ctx.fillStyle = mix(DAY.groundEdge, NIGHT.groundEdge, m);
  ctx.fillRect(0, FLOOR_Y, W, 6);

  if (m > 0.15) {
    ctx.save();
    ctx.globalAlpha = m * 0.85;
    ctx.strokeStyle = mix(DAY.groundEdge, NIGHT.groundEdge, m);
    ctx.shadowColor = '#5ce1e6';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, FLOOR_Y + 1);
    ctx.lineTo(W, FLOOR_Y + 1);
    ctx.stroke();
    ctx.restore();
  }

  const dashShift = G.worldX % 120;
  ctx.fillStyle = m > 0.5 ? 'rgba(160,230,255,.14)' : 'rgba(255,255,255,.28)';
  for (let x = -dashShift; x < W + 120; x += 120) {
    rr(x, FLOOR_Y + 19, 34, 4, 2);
    ctx.fill();
  }
}

/* ---------- obstacles ---------- */
function drawObstacles() {
  for (const o of G.obstacles) {
    const x = o.wx - G.worldX;
    if (x + o.w < -40 || x > W + 40) continue;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.28)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 5;
    if (o.type === 'crate') drawCrate(x, o.y, o.w, o.h);
    else if (o.type === 'barrier') drawBarrier(x, o.y, o.w, o.h);
    else if (o.type === 'bin') drawBin(x, o.y, o.w, o.h);
    else if (o.type === 'pipe') drawPipe(x, o.y, o.w, o.h);
    else if (o.type === 'sign') drawSign(x, o.y, o.w, o.h);
    else drawAC(x, o.y, o.w, o.h);
    ctx.restore();
  }
}

function drawCrate(x, y, w, h) {
  rr(x, y, w, h, 6);
  ctx.fillStyle = '#b57a44';
  ctx.fill();
  ctx.strokeStyle = '#6b401d';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.save();
  rr(x, y, w, h, 6);
  ctx.clip();
  ctx.strokeStyle = 'rgba(107,64,29,.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.35);
  ctx.lineTo(x + w, y + h * 0.35);
  ctx.moveTo(x, y + h * 0.7);
  ctx.lineTo(x + w, y + h * 0.7);
  ctx.moveTo(x + 4, y + h);
  ctx.lineTo(x + w - 4, y);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.fillRect(x + 5, y + 5, w - 10, 5);
  ctx.restore();

  ctx.fillStyle = '#7c4d25';
  for (const [bx, by] of [
    [x + 7, y + 7],
    [x + w - 7, y + 7],
    [x + 7, y + h - 7],
    [x + w - 7, y + h - 7],
  ]) {
    dot(bx, by, 2);
    ctx.fill();
  }
}

function drawBarrier(x, y, w, h) {
  ctx.fillStyle = '#565064';
  ctx.fillRect(x + 7, y + 22, 7, h - 22);
  ctx.fillRect(x + w - 14, y + 22, 7, h - 22);
  ctx.fillStyle = '#77718a';
  ctx.fillRect(x + 5, y + h - 5, 11, 4);
  ctx.fillRect(x + w - 16, y + h - 5, 11, 4);

  rr(x, y, w, 24, 5);
  ctx.fillStyle = '#f5c542';
  ctx.fill();
  ctx.strokeStyle = '#7a5a12';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.save();
  rr(x, y, w, 24, 5);
  ctx.clip();
  ctx.fillStyle = 'rgba(58,46,46,.85)';
  for (let i = -24; i < w + 24; i += 24) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + 24);
    ctx.lineTo(x + i + 24, y);
    ctx.lineTo(x + i + 34, y);
    ctx.lineTo(x + i + 10, y + 24);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,.55)';
  dot(x + w / 2, y + 12, 3);
  ctx.fill();
}

function drawBin(x, y, w, h) {
  rr(x + 2, y + 8, w - 4, h - 8, 7);
  ctx.fillStyle = '#2fa39b';
  ctx.fill();
  ctx.strokeStyle = '#135c57';
  ctx.lineWidth = 3;
  ctx.stroke();

  rr(x - 1, y, w + 2, 11, 5);
  ctx.fillStyle = '#43c2b9';
  ctx.fill();
  ctx.strokeStyle = '#135c57';
  ctx.stroke();

  ctx.strokeStyle = 'rgba(11,71,67,.5)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 4 + ((w - 8) / 4) * i, y + 16);
    ctx.lineTo(x + 4 + ((w - 8) / 4) * i, y + h - 6);
    ctx.stroke();
  }

  rr(x + w / 2 - 7, y - 4, 14, 6, 3);
  ctx.fillStyle = '#2b8f88';
  ctx.fill();
  ctx.strokeStyle = '#135c57';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawPipe(x, y, w, h) {
  rr(x, y, w, h, 8);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#c3ccec');
  g.addColorStop(0.5, '#96a2cd');
  g.addColorStop(1, '#727ea8');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#454f75';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = 'rgba(69,79,117,.55)';
  for (let i = 1; i < 3; i++) {
    ctx.fillRect(x + (w / 3) * i - 3, y + 2, 6, h - 4);
  }
  ctx.fillStyle = '#4d587f';
  dot(x + 9, y + 10, 2.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.fillRect(x + 8, y + 5, w - 26, 4);
}

function drawSign(x, y, w, h) {
  ctx.fillStyle = '#5a4b6e';
  ctx.fillRect(x + w / 2 - 4, y + 32, 8, h - 32);

  rr(x, y, w, 36, 7);
  ctx.fillStyle = '#ff6b6b';
  ctx.fill();
  ctx.strokeStyle = '#8a2e3e';
  ctx.lineWidth = 3;
  ctx.stroke();

  if (G.mood > 0.4) {
    ctx.save();
    ctx.globalAlpha = G.mood;
    ctx.shadowColor = '#ff6b9d';
    ctx.shadowBlur = 14;
    rr(x, y, w, 36, 7);
    ctx.strokeStyle = 'rgba(255,107,157,.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x + w / 2, y + 18);
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ellipsePath(-2, 0, 9, 5);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(14, -5);
  ctx.lineTo(14, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a2e3e';
  dot(-5, -1, 1.4);
  ctx.fill();
  ctx.restore();
}

function drawAC(x, y, w, h) {
  rr(x, y, w, h, 6);
  ctx.fillStyle = '#cfd8e6';
  ctx.fill();
  ctx.strokeStyle = '#5c6579';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(92,101,121,.6)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 7, y + 12 + i * 9);
    ctx.lineTo(x + w * 0.42, y + 12 + i * 9);
    ctx.stroke();
  }

  const fx = x + w * 0.72;
  const fy = y + h / 2;
  ctx.strokeStyle = '#5c6579';
  dot(fx, fy, 10);
  ctx.stroke();
  ctx.fillStyle = '#8792aa';
  dot(fx, fy, 2.5);
  ctx.fill();
  ctx.strokeStyle = '#8792aa';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(a) * 8, fy + Math.sin(a) * 8);
    ctx.stroke();
  }

  ctx.fillStyle = '#5c6579';
  ctx.fillRect(x + 6, y - 4, 14, 5);
  ctx.fillRect(x + w - 20, y - 4, 14, 5);
}

/* ---------- pickups ---------- */
function drawCoinAt(x, y, phase) {
  const spin = Math.cos(time * 4.5 + phase);
  ctx.save();
  ctx.translate(x, y);

  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
  g.addColorStop(0, 'rgba(255,215,106,.35)');
  g.addColorStop(1, 'rgba(255,215,106,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-26, -26, 52, 52);

  ctx.scale(0.28 + 0.72 * Math.abs(spin), 1);
  ctx.fillStyle = '#ffd166';
  ctx.strokeStyle = '#b57a10';
  ctx.lineWidth = 2.5;
  ellipsePath(0, 0, 13, 13);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#c8891c';
  ellipsePath(-1.5, 0, 6.2, 4.4);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.lineTo(9, -4);
  ctx.lineTo(9, 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,.65)';
  dot(-4, -5, 2.2);
  ctx.fill();
  ctx.restore();
}

function drawPickups() {
  for (const c of G.pickups) {
    const x = c.wx - G.worldX;
    if (x < -40 || x > W + 40) continue;
    drawCoinAt(x, c.y + Math.sin(time * 3 + c.phase) * 4, c.phase);
  }
}

const POWER_COLORS = {
  shield: '#5ee7ff',
  magnet: '#ff6b9d',
  slow: '#b9a6ff',
  heart: '#ff6b6b',
};

function drawPowerups() {
  for (const q of G.powerups) {
    const x = q.wx - G.worldX;
    if (x < -60 || x > W + 60) continue;
    const y = q.y + Math.sin(time * 3 + q.phase) * 4;
    const col = POWER_COLORS[q.kind] || '#fff';

    ctx.save();
    ctx.translate(x, y);
    const pulse = 1 + Math.sin(time * 4 + q.phase) * 0.05;
    ctx.scale(pulse, pulse);

    ctx.globalAlpha = 0.18;
    ctx.fillStyle = col;
    dot(0, 0, 28);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(14,10,30,.9)';
    rr(-17, -17, 34, 34, 11);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = col;
    ctx.shadowBlur = 12;
    rr(-17, -17, 34, 34, 11);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';

    if (q.kind === 'shield') {
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(9, -7);
      ctx.lineTo(8, 1);
      ctx.quadraticCurveTo(6, 8, 0, 11);
      ctx.quadraticCurveTo(-6, 8, -8, 1);
      ctx.lineTo(-9, -7);
      ctx.closePath();
      ctx.globalAlpha = 0.2;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
    } else if (q.kind === 'magnet') {
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, -2, 7, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(7, -2);
      ctx.lineTo(7, 4);
      ctx.moveTo(-7, -2);
      ctx.lineTo(-7, 4);
      ctx.stroke();
    } else if (q.kind === 'slow') {
      ctx.beginPath();
      ctx.moveTo(-7, -9);
      ctx.lineTo(7, -9);
      ctx.lineTo(-2, 0);
      ctx.lineTo(7, 9);
      ctx.lineTo(-7, 9);
      ctx.lineTo(2, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      heartPath(0, 0, 8);
      ctx.fill();
    }
    ctx.restore();
  }
}

/* ---------- characters ---------- */
function drawCat(x, y, s, t, run) {
  const ph = run ? Math.sin(t * 19) : Math.sin(t * 2.1) * 0.35;
  const ph2 = run ? Math.sin(t * 19 + Math.PI) : Math.sin(t * 2.1 + 1.5) * 0.35;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  ctx.strokeStyle = '#c47a3a';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16, 6);
  ctx.quadraticCurveTo(-36, 4 + ph * 3, -33, -20 - ph * 6);
  ctx.stroke();

  ctx.fillStyle = '#d98b4a';
  ellipsePath(-11, 16 + ph * 3.5, 7, 9);
  ctx.fill();
  ellipsePath(9, 16 + ph2 * 3.5, 7, 9);
  ctx.fill();

  ctx.fillStyle = '#f2a65a';
  ctx.strokeStyle = '#8a4f24';
  ctx.lineWidth = 3;
  ellipsePath(-2, 0, 20, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,226,180,.7)';
  ellipsePath(6, 4, 10, 14);
  ctx.fill();

  ctx.strokeStyle = '#d98336';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-12, -6, 9, -0.5, 0.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-10, 4, 8, -0.7, 0.8);
  ctx.stroke();

  ctx.save();
  ctx.translate(2, -9);
  ctx.rotate(0.08);
  ctx.fillStyle = '#2ec4b6';
  ctx.strokeStyle = '#167f77';
  ctx.lineWidth = 2;
  rr(-6, -5, 26, 9, 4.5);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5, -1);
  ctx.quadraticCurveTo(-18, 2 + ph * 2, -25, 10 + ph * 3);
  ctx.lineTo(-17, 13 + ph * 3);
  ctx.quadraticCurveTo(-12, 5, 0, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#f7b267';
  ctx.strokeStyle = '#8a4f24';
  ctx.lineWidth = 3;
  ellipsePath(11, -22, 15, 14);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(-4, -46);
  ctx.lineTo(10, -37);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(16, -36);
  ctx.lineTo(24, -46);
  ctx.lineTo(26, -30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f2a0a0';
  ctx.beginPath();
  ctx.moveTo(2, -34);
  ctx.lineTo(-1, -42);
  ctx.lineTo(7, -37);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, -36);
  ctx.lineTo(23, -42);
  ctx.lineTo(23, -32);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#3d2a23';
  dot(5, -24, 2.1);
  ctx.fill();
  dot(16, -24, 2.1);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  dot(5.8, -24.8, 0.8);
  ctx.fill();
  dot(16.8, -24.8, 0.8);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,236,205,.9)';
  ellipsePath(8, -16.5, 5, 3.8);
  ctx.fill();
  ellipsePath(15, -16.5, 5, 3.8);
  ctx.fill();
  ctx.fillStyle = '#c96f63';
  ctx.beginPath();
  ctx.moveTo(9.5, -19);
  ctx.lineTo(13.5, -19);
  ctx.lineTo(11.5, -16.5);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#7a4632';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(9.5, -15.5, 2.4, 0.2, Math.PI * 0.9);
  ctx.arc(13.5, -15.5, 2.4, 0.1, Math.PI * 0.8);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(90,55,35,.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(4, -17);
  ctx.lineTo(-5, -19);
  ctx.moveTo(4, -15);
  ctx.lineTo(-6, -14);
  ctx.moveTo(19, -17);
  ctx.lineTo(28, -20);
  ctx.moveTo(19, -15);
  ctx.lineTo(29, -14);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,120,120,.28)';
  dot(2, -18, 3);
  ctx.fill();
  dot(22, -18, 3);
  ctx.fill();

  ctx.strokeStyle = '#d98336';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(7, -35);
  ctx.lineTo(9, -30);
  ctx.moveTo(13, -36);
  ctx.lineTo(13, -31);
  ctx.stroke();

  ctx.restore();
}

function drawBat(x, y, s, t) {
  const flap = Math.sin(t * 12);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  ctx.fillStyle = '#4a3a86';
  ctx.strokeStyle = '#241a4a';
  ctx.lineWidth = 2.5;

  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.quadraticCurveTo(26, -24 - flap * 12, 48, -6 - flap * 18);
  ctx.quadraticCurveTo(34, 0 - flap * 6, 22, 8);
  ctx.quadraticCurveTo(12, 6, 0, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#5b48a6';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.quadraticCurveTo(-26, -24 - flap * 12, -48, -6 - flap * 18);
  ctx.quadraticCurveTo(-34, 0 - flap * 6, -22, 8);
  ctx.quadraticCurveTo(-12, 6, 0, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(36,26,74,.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(2, -2);
  ctx.quadraticCurveTo(20, -12, 44, -6 - flap * 16);
  ctx.moveTo(2, 2);
  ctx.quadraticCurveTo(22, 0, 40, -2 - flap * 10);
  ctx.moveTo(-2, -2);
  ctx.quadraticCurveTo(-20, -12, -44, -6 - flap * 16);
  ctx.stroke();

  ctx.fillStyle = '#4b3a8c';
  ctx.strokeStyle = '#241a4a';
  ctx.lineWidth = 3;
  ellipsePath(0, 2, 13, 17);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(0, -7);
  ctx.rotate(-0.06);
  ctx.fillStyle = '#2ec4b6';
  ctx.strokeStyle = '#167f77';
  ctx.lineWidth = 2;
  rr(-9, -4, 21, 8, 4);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.quadraticCurveTo(-20, 4 + flap * 2, -26, 12 + flap * 4);
  ctx.lineTo(-17, 13);
  ctx.quadraticCurveTo(-12, 4, -2, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#5b48a6';
  ellipsePath(6, -16, 12.5, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#5b48a6';
  ctx.beginPath();
  ctx.moveTo(-2, -26);
  ctx.lineTo(-6, -40);
  ctx.lineTo(8, -31);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(14, -29);
  ctx.lineTo(22, -38);
  ctx.lineTo(22, -24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#8a6fd0';
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(-3, -36);
  ctx.lineTo(5, -30);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(16, -29);
  ctx.lineTo(20, -34);
  ctx.lineTo(20, -27);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.ellipse(3, -17, 2.6, 3.4, -0.2, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(12, -18, 2.6, 3.4, 0.15, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#3a2450';
  ellipsePath(3, -17, 0.9, 2.5);
  ctx.fill();
  ellipsePath(12, -18, 0.9, 2.5);
  ctx.fill();

  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(4, -9);
  ctx.lineTo(6, -9);
  ctx.lineTo(5, -5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(9, -9);
  ctx.lineTo(11, -9);
  ctx.lineTo(10, -5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#3f3175';
  ellipsePath(-4, 19, 3.5, 4);
  ctx.fill();
  ellipsePath(4, 19, 3.5, 4);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,120,160,.25)';
  dot(-1, -12, 2.6);
  ctx.fill();
  dot(13, -12, 2.6);
  ctx.fill();

  ctx.restore();
}

function drawPlayer() {
  const p = G.player;
  if (!p || p.dead) return;
  if (p.invuln > 0 && Math.floor(time * 22) % 2 === 0) return;

  if (!p.flipping) {
    const sy = p.side === 0 ? FLOOR_Y + 8 : CEIL_Y - 2;
    ctx.save();
    ctx.globalAlpha = p.side === 0 ? 0.22 : 0.12;
    ctx.fillStyle = '#000';
    ellipsePath(p.x, sy, 24, 7);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  const sq = clamp(p.squash, -1, 1);
  ctx.scale(1 + sq * 0.16, 1 - sq * 0.2);
  ctx.rotate(p.rot);
  const form = p.flipping ? (p.flipT < 0.5 ? p.fromSide : p.side) : p.side;
  if (form === 0) drawCat(0, 0, 1, time, !p.flipping);
  else drawBat(0, 0, 1, time);
  ctx.restore();

  if (G.shield) {
    ctx.save();
    const a = 0.5 + 0.25 * Math.sin(time * 4);
    ctx.strokeStyle = 'rgba(94,231,255,' + a.toFixed(3) + ')';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#5ee7ff';
    ctx.shadowBlur = 12;
    dot(p.x, p.y, 31);
    ctx.stroke();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#5ee7ff';
    ctx.fill();
    ctx.restore();
  }

  if (G.magnetT > 0) {
    for (let i = 0; i < 3; i++) {
      const a = time * 3 + (i / 3) * TAU;
      ctx.fillStyle = 'rgba(255,107,157,.85)';
      dot(p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 20, 2.2);
      ctx.fill();
    }
  }
}

/* ---------- effects drawing ---------- */
function drawFx() {
  for (const r of G.rings) {
    const t = r.life / r.maxLife;
    ctx.save();
    ctx.globalAlpha = t * 0.8;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3;
    dot(r.x, r.y, r.maxR * (1 - t));
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  for (const p of G.parts) {
    const a = Math.min(1, p.life / p.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    dot(p.x, p.y, p.size * (0.4 + a * 0.6));
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const t of G.texts) {
    const a = Math.min(1, t.life / t.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    font(t.size, '800');
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,12,36,.75)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/* ---------- heart / buttons / HUD ---------- */
function heartPath(x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.4);
  ctx.bezierCurveTo(x - s * 1.15, y - s * 0.35, x - s * 0.6, y - s * 1.05, x, y - s * 0.42);
  ctx.bezierCurveTo(x + s * 0.6, y - s * 1.05, x + s * 1.15, y - s * 0.35, x, y + s * 0.4);
  ctx.closePath();
}

function drawHeart(x, y, s, fill, stroke) {
  ctx.save();
  heartPath(x, y, s);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (fill !== 'rgba(255,255,255,.14)') {
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    dot(x - s * 0.4, y - s * 0.42, s * 0.16);
    ctx.fill();
  }
  ctx.restore();
}

function drawIconButton(b, kind) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,22,.34)';
  rr(b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.14)';
  ctx.lineWidth = 1.5;
  rr(b.x, b.y, b.w, b.h, 12);
  ctx.stroke();

  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.strokeStyle = 'rgba(255,255,255,.9)';

  if (kind === 'pause') {
    rr(-6, -7, 4.5, 14, 2);
    ctx.fill();
    rr(2, -7, 4.5, 14, 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(-8, -3);
    ctx.lineTo(-3, -3);
    ctx.lineTo(2, -8);
    ctx.lineTo(2, 8);
    ctx.lineTo(-3, 3);
    ctx.lineTo(-8, 3);
    ctx.closePath();
    ctx.fill();

    if (Sound.muted) {
      ctx.beginPath();
      ctx.moveTo(-8, 8);
      ctx.lineTo(9, -9);
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.stroke();
    } else {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(3, 0, 5, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3, 0, 9, -0.9, 0.9);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTopButtons(showPause) {
  if (showPause !== false) drawIconButton(BTN.pause, 'pause');
  drawIconButton(BTN.mute, 'mute');
}

function drawHUD() {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = 'rgba(255,255,255,.62)';
  font(11, '800');
  ctx.fillText('SCORE', 20, 28);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(12,8,24,.55)';
  ctx.strokeText('SCORE', 20, 28);
  ctx.fillStyle = '#fff';
  font(32, '900');
  ctx.strokeText(fmt(G.score), 20, 60);
  ctx.fillText(fmt(G.score), 20, 60);

  for (let i = 0; i < 3; i++) {
    const alive = i < G.hearts;
    drawHeart(
      27 + i * 26,
      76,
      9,
      alive ? '#ff5c7a' : 'rgba(255,255,255,.14)',
      alive ? '#7c1e30' : 'rgba(255,255,255,.22)'
    );
  }

  ctx.fillStyle = 'rgba(255,255,255,.5)';
  font(11, '700');
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(12,8,24,.5)';
  const liveBest = 'BEST ' + fmt(Math.max(G.best, G.score));
  ctx.strokeText(liveBest, 20, 110);
  ctx.fillText(liveBest, 20, 110);

  let ey = 126;
  const chips = [];
  if (G.shield) chips.push(['SHIELD', '#5ee7ff']);
  if (G.magnetT > 0) chips.push(['MAGNET ' + Math.ceil(G.magnetT), '#ff6b9d']);
  if (G.slowT > 0) chips.push(['SLOW ' + Math.ceil(G.slowT), '#b9a6ff']);
  for (const [label, color] of chips) {
    ctx.fillStyle = 'rgba(10,8,22,.4)';
    rr(16, ey, 12 + label.length * 6.4, 18, 9);
    ctx.fill();
    ctx.fillStyle = color;
    font(10, '800');
    ctx.fillText(label, 23, ey + 12.5);
    ey += 23;
  }

  if (G.combo >= 2) {
    const cw = 128;
    const cx = W / 2 - cw / 2;
    const cy = 14;
    ctx.fillStyle = 'rgba(10,8,22,.45)';
    rr(cx, cy, cw, 34, 17);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,.5)';
    ctx.lineWidth = 1.5;
    rr(cx, cy, cw, 34, 17);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    font(16, '900');
    ctx.fillText('x' + G.mult, cx + 26, cy + 23);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    font(11, '800');
    ctx.fillText(G.combo + ' COMBO', cx + 84, cy + 22);
    ctx.fillStyle = 'rgba(255,209,102,.7)';
    ctx.fillRect(cx + 12, cy + 29, (cw - 24) * Math.max(0, G.comboT / 2.6), 2);
  }

  ctx.restore();
}

function drawPillButton(rect, label, pulse) {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  const s = pulse ? 1 + Math.sin(time * 3) * 0.018 : 1;
  ctx.scale(s, s);

  const g = ctx.createLinearGradient(0, -rect.h / 2, 0, rect.h / 2);
  g.addColorStop(0, '#ff9a6b');
  g.addColorStop(1, '#ff4f7e');
  ctx.shadowColor = 'rgba(255,79,126,.45)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 6;
  rr(-rect.w / 2, -rect.h / 2, rect.w, rect.h, rect.h / 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 2;
  rr(-rect.w / 2, -rect.h / 2, rect.w, rect.h, rect.h / 2);
  ctx.stroke();

  ctx.fillStyle = '#fff';
  font(21, '900');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1.5);
  ctx.restore();
}

/* ---------- screens ---------- */
function drawMenu() {
  const m = G.mood;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = 'rgba(255,255,255,.68)';
  font(11, '800');
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(24,13,42,.4)';
  ctx.strokeText('ONE TAP · TWO WORLDS · ENDLESS RUN', W / 2, 96);
  ctx.fillText('ONE TAP · TWO WORLDS · ENDLESS RUN', W / 2, 96);

  ctx.save();
  ctx.textAlign = 'center';
  font(76, '900');
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(24,13,42,.85)';
  ctx.strokeText('FLIP', W / 2, 186);
  ctx.strokeText('KITTY', W / 2, 258);
  const g = ctx.createLinearGradient(0, 120, 0, 270);
  g.addColorStop(0, '#ffe9a8');
  g.addColorStop(0.5, '#ffb36b');
  g.addColorStop(1, '#ff5f9e');
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(255,120,170,.45)';
  ctx.shadowBlur = 26;
  ctx.fillText('FLIP', W / 2, 186);
  ctx.fillText('KITTY', W / 2, 258);
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,.92)';
  font(16, '700');
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(24,13,42,.55)';
  ctx.strokeText('Daycat by day. Nightbat by night.', W / 2, 300);
  ctx.fillText('Daycat by day. Nightbat by night.', W / 2, 300);

  ctx.fillStyle = m > 0.5 ? 'rgba(92,225,230,.25)' : 'rgba(120,70,40,.25)';
  rr(34, 462, 170, 8, 4);
  ctx.fill();

  drawCat(112, 424 + Math.sin(time * 2.1) * 2, 1.7, time, false);
  drawBat(368, 392 + Math.sin(time * 2.4 + 1) * 6, 1.3, time);

  ctx.save();
  ctx.strokeStyle = 'rgba(255,209,102,.7)';
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 9]);
  ctx.lineCap = 'round';
  ctx.lineDashOffset = -time * 26;
  ctx.beginPath();
  ctx.moveTo(210, 430);
  ctx.quadraticCurveTo(270, 340, 320, 386);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,209,102,.8)';
  ctx.beginPath();
  ctx.moveTo(320, 386);
  ctx.lineTo(306, 380);
  ctx.lineTo(311, 394);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawCoinAt(252, 372 + Math.sin(time * 2.6) * 5, 2);
  drawPillButton(START_BTN, 'PLAY', true);

  const bw = 196;
  const bx = W / 2 - bw / 2;
  ctx.fillStyle = 'rgba(10,8,24,.34)';
  rr(bx, 590, bw, 34, 17);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)';
  ctx.lineWidth = 1.5;
  rr(bx, 590, bw, 34, 17);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  font(13, '800');
  ctx.textBaseline = 'middle';
  ctx.fillText('BEST  ' + fmt(G.best), W / 2, 608);
  ctx.textBaseline = 'alphabetic';

  const hintLight = m > 0.5;
  ctx.fillStyle = hintLight ? 'rgba(255,255,255,.82)' : 'rgba(43,33,64,.8)';
  font(12, '700');
  ctx.lineWidth = 3;
  ctx.strokeStyle = hintLight ? 'rgba(24,13,42,.55)' : 'rgba(255,255,255,.6)';
  ctx.strokeText('TAP · CLICK · SPACE TO FLIP', W / 2, 758);
  ctx.fillText('TAP · CLICK · SPACE TO FLIP', W / 2, 758);

  drawTopButtons(false);
}

function drawPause() {
  ctx.fillStyle = 'rgba(7,4,16,.55)';
  ctx.fillRect(0, 0, W, H);

  const x = 90;
  const y = 292;
  const w = 300;
  const h = 176;
  ctx.fillStyle = 'rgba(22,14,42,.92)';
  rr(x, y, w, h, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.1)';
  ctx.lineWidth = 2;
  rr(x, y, w, h, 24);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  font(34, '900');
  ctx.fillText('PAUSED', W / 2, y + 66);
  ctx.fillStyle = 'rgba(255,255,255,.6)';
  font(13, '700');
  ctx.fillText('Tap anywhere to resume', W / 2, y + 108);
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  font(11, '700');
  ctx.fillText('P / ESC', W / 2, y + 140);

  drawTopButtons(true);
}

function drawGameOver() {
  const fade = Math.min(1, G.overT / 0.35);
  ctx.save();
  ctx.globalAlpha = fade;

  ctx.fillStyle = 'rgba(7,4,16,.5)';
  ctx.fillRect(0, 0, W, H);

  const x = 44;
  const y = 196;
  const w = W - 88;
  const h = 424;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.4)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = 'rgba(22,14,42,.94)';
  rr(x, y, w, h, 26);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.1)';
  ctx.lineWidth = 2;
  rr(x, y, w, h, 26);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const catEnd = G.player ? G.player.side === 0 : true;
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  font(11, '800');
  ctx.fillText('RUN COMPLETE', W / 2, y + 40);

  ctx.fillStyle = '#fff';
  font(38, '900');
  ctx.fillText(catEnd ? 'CAT NAP!' : 'NIGHT NIGHT!', W / 2, y + 88);

  if (G.newBest) {
    ctx.save();
    ctx.translate(W / 2, y + 122);
    ctx.rotate(-0.06);
    ctx.fillStyle = '#ffd166';
    rr(-58, -13, 116, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#4a3200';
    font(12, '900');
    ctx.textBaseline = 'middle';
    ctx.fillText('NEW BEST!', 0, 1);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
  }

  ctx.fillStyle = 'rgba(255,255,255,.52)';
  font(12, '800');
  ctx.fillText('SCORE', W / 2, y + 152);
  ctx.fillStyle = '#fff';
  font(54, '900');
  ctx.fillText(fmt(G.score), W / 2, y + 200);

  ctx.fillStyle = 'rgba(255,255,255,.55)';
  font(13, '700');
  ctx.fillText('BEST ' + fmt(G.best), W / 2, y + 230);

  const chipY = y + 258;
  const cw = 148;
  ctx.fillStyle = 'rgba(255,255,255,.06)';
  rr(W / 2 - cw - 8, chipY, cw, 44, 14);
  ctx.fill();
  rr(W / 2 + 8, chipY, cw, 44, 14);
  ctx.fill();

  ctx.save();
  ctx.translate(W / 2 - cw + 20, chipY + 22);
  ctx.scale(1.1, 1.1);
  ctx.fillStyle = '#ffd166';
  ellipsePath(0, 0, 8, 5);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(12, -4);
  ctx.lineTo(12, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#fff';
  font(18, '900');
  ctx.textAlign = 'left';
  ctx.fillText(String(G.coinCount), W / 2 - cw + 42, chipY + 29);
  ctx.fillStyle = 'rgba(255,255,255,.45)';
  font(9, '800');
  ctx.fillText('FISH', W / 2 - cw + 42, chipY + 40);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  font(18, '900');
  ctx.fillText(Math.floor(G.distance / 50) + ' m', W / 2 + cw - 12, chipY + 29);
  ctx.fillStyle = 'rgba(255,255,255,.45)';
  font(9, '800');
  ctx.fillText('DISTANCE', W / 2 + cw - 12, chipY + 40);
  ctx.textAlign = 'center';

  drawPillButton(RETRY_BTN, 'RUN AGAIN', false);

  ctx.fillStyle = 'rgba(255,255,255,.45)';
  font(11, '700');
  ctx.fillText('Tap anywhere to play again', W / 2, y + 400);

  drawTopButtons(false);
  ctx.restore();
}

function drawTutorial() {
  if (!(G.tutorialT > 0) || G.firstFlip) return;
  const a = Math.min(1, G.tutorialT / 0.7);
  const pulse = 0.65 + 0.35 * Math.sin(time * 5);

  ctx.save();
  ctx.globalAlpha = a;
  const x = W / 2 - 110;
  const y = 330;
  ctx.fillStyle = 'rgba(10,8,24,.6)';
  rr(x, y, 220, 58, 29);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.16)';
  ctx.lineWidth = 1.5;
  rr(x, y, 220, 58, 29);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,' + (0.6 + 0.4 * pulse).toFixed(2) + ')';
  font(17, '900');
  ctx.fillText('TAP TO FLIP', W / 2, y + 23);
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  font(10, '700');
  ctx.fillText('DAY · NIGHT', W / 2, y + 43);
  ctx.restore();
}

function drawOverlays() {
  if (G.flash > 0) {
    ctx.fillStyle = 'rgba(255,60,90,' + (G.flash * 0.28).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (G.slowT > 0) {
    ctx.save();
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, 'rgba(80,190,255,0)');
    g.addColorStop(1, 'rgba(80,190,255,.16)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

/* ---------- main loop ---------- */
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  if (G.shake > 0) {
    ctx.translate(rand(-1, 1) * G.shake * 10, rand(-1, 1) * G.shake * 10);
  }
  drawBackground();
  if (G.state !== 'menu') {
    drawPickups();
    drawPowerups();
    drawObstacles();
    drawPlayer();
  }
  drawFx();
  ctx.restore();

  drawOverlays();

  if (G.state === 'menu') {
    drawMenu();
  } else {
    drawHUD();
    if (G.state === 'playing') {
      drawTopButtons();
      drawTutorial();
    }
    if (G.state === 'paused') drawPause();
    if (G.state === 'gameover') drawGameOver();
  }
}

let last = performance.now();

function frame(now) {
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(Math.max(raw, 0), 0.05);
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

/* Optional debug hook; add #debug to the URL to inspect state from the console. */
if (location.hash === '#debug') {
  window.__flip = { G, startGame, gameOver, flip };
}

})();
