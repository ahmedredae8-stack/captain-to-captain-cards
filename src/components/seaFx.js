/**
 * seaFx.js — Sea visual-effects system (Canvas2D, no dependencies).
 *
 *   const fx = createSeaFx({ backCanvas, frontCanvas, onThunder });
 *   await fx.setScene(config);            // JSON from src/data/seaFx/<sea>.json
 *   fx.setMode('night');                  // 'day' | 'night' | 'burned-day' | 'burned-night'
 *   fx.setWeather({ rain: .6, lightning: true, auto: false });
 *   fx.setQuality('high');                // 'low' | 'high'
 *
 * Back canvas  (under the ships): heat haze, sun rays, moon, stars, birds, water glitter/reflections,
 *                                 windows, fire light, smoke, flames, far embers, sea-specific sky effects.
 * Front canvas (over the ships) : ash/snow/dust, near sparks, rain, ripples, fog, darkening, lightning.
 *
 * All coordinates in the config are 0..1 relative to the 1080x1935 background and are mapped with the
 * same "background-size: cover; background-position: center" rule as the background itself.
 * setWeather({ lightning: 'now' }) fires a single strike immediately (used by the preview button).
 */
const BW = 1080, BH = 1935, TAU = Math.PI * 2;
const MODES = ['day', 'night', 'burned-day', 'burned-night'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const sstep = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- value noise ---------- */
const PERM = new Uint8Array(512);
(() => { const p = []; for (let i = 0; i < 256; i++) p[i] = i; const r = rng(1337); for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; })();
function n2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (a, b) => PERM[(PERM[a & 255] + b) & 255] / 255;
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}

/* ---------- procedural sprites ---------- */
const _glow = {};
function glow(r, g, b) {
  const k = r + ',' + g + ',' + b; if (_glow[k]) return _glow[k];
  const c = mkCanvas(128, 128), x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(.25, `rgba(${r},${g},${b},.55)`);
  gr.addColorStop(.6, `rgba(${r},${g},${b},.15)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return (_glow[k] = c);
}
const FLAME_RAMP = [[255, 248, 200], [255, 222, 120], [255, 178, 56], [255, 128, 28], [236, 78, 16], [186, 44, 10], [112, 26, 8], [58, 20, 14]];
let _flameSprites = null, _puffs = null, _fog = null, _aur = null;
const RAMP = [[0, 120, 15, 5], [.25, 215, 45, 10], [.5, 255, 115, 20], [.75, 255, 190, 60], [1, 255, 245, 190]];
function ramp(t) { for (let i = 1; i < RAMP.length; i++) if (t <= RAMP[i][0]) { const a = RAMP[i - 1], b = RAMP[i], k = (t - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; } return [255, 245, 190]; }
function makeTongue(seed) {
  const w = 64, h = 160, c = mkCanvas(w, h), x = c.getContext('2d'), id = x.createImageData(w, h), d = id.data, r = rng(seed), ph = [r() * 6, r() * 6, r() * 6], lean = (r() - .5) * .6, off = r() * 50;
  for (let y = 0; y < h; y++) {
    const s = 1 - y / (h - 1), cx = w / 2 + lean * Math.sin(s * 2.6 + ph[0]) * w * .28 * s, prof = Math.pow(Math.max(0, 1 - Math.pow(s, 1.5)), .8), hw = w * .46 * prof * (.8 + .2 * Math.sin(s * 9 + ph[1]) + .12 * Math.sin(s * 21 + ph[2]));
    for (let xx = 0; xx < w; xx++) {
      const dd = Math.abs(xx - cx) / Math.max(.5, hw); if (dd >= 1) continue;
      let t = (1 - Math.pow(dd, 1.4)) * (1 - Math.pow(s, .9) * .92); t *= .7 + .6 * n2(xx * .17 + off, y * .065 + off); t = clamp(t * 1.15, 0, 1);
      const col = ramp(t), a = sstep(.02, .3, t) * sstep(0, .45, 1 - dd) * (1 - sstep(.84, 1, y / (h - 1))) * .92, i = (y * w + xx) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = a * 255;
    }
  }
  x.putImageData(id, 0, 0);
  const o = mkCanvas(w, h), ox = o.getContext('2d'); try { ox.filter = 'blur(1.4px)'; } catch (e) { /* no ctx.filter */ } ox.drawImage(c, 0, 0); return o;
}
let _tongues = null; const tongues = () => _tongues || (_tongues = [3, 17, 29, 41, 53, 67].map(makeTongue));
const flameSprites = () => _flameSprites || (_flameSprites = FLAME_RAMP.map(c => glow(c[0], c[1], c[2])));
function makePuff(rgb, seed) {
  const c = mkCanvas(128, 128), x = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 14; i++) {
    const a = r() * TAU, d = r() * 34, cx = 64 + Math.cos(a) * d, cy = 64 + Math.sin(a) * d, rr = 22 + r() * 26;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, `rgba(${rgb},.24)`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  }
  return c;
}
const puffs = () => _puffs || (_puffs = { gray: [makePuff('96,92,90', 11), makePuff('84,80,80', 23)], black: [makePuff('22,22,26', 37), makePuff('30,28,30', 41)], lit: [makePuff('150,70,28', 53), makePuff('170,86,32', 61)] });
function fogSprite() {
  if (_fog) return _fog; const c = mkCanvas(256, 96), x = c.getContext('2d'), r = rng(5);
  for (let i = 0; i < 16; i++) { const cx = 30 + r() * 196, cy = 30 + r() * 36, rr = 26 + r() * 30, g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 96); }
  return (_fog = c);
}
const tintFog = (() => { const m = {}; return (r, g, b) => { const k = r + ',' + g + ',' + b; if (m[k]) return m[k]; const s = fogSprite(), c = mkCanvas(256, 96), x = c.getContext('2d'); x.drawImage(s, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(0, 0, 256, 96); return (m[k] = c); }; })();
function auroraSprite(col) {
  const k = col.join(','); _aur = _aur || {}; if (_aur[k]) return _aur[k];
  const c = mkCanvas(4, 128), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, `rgba(${k},0)`); g.addColorStop(.18, `rgba(${k},.9)`); g.addColorStop(.5, `rgba(${k},.35)`); g.addColorStop(1, `rgba(${k},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 4, 128); return (_aur[k] = c);
}

/* ---------- asset loading ---------- */
const imgCache = new Map();
function loadImg(src, cors) {
  const key = (cors ? 'c:' : 'n:') + src; let p = imgCache.get(key);
  if (!p) { p = new Promise((res, rej) => { const i = new Image(); if (cors) i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => { imgCache.delete(key); rej(new Error('load ' + src)); }; i.src = src; }); imgCache.set(key, p); }
  return p;
}

export function createSeaFx({ backCanvas, frontCanvas, onThunder } = {}) {
  const bx = backCanvas.getContext('2d'), fx = frontCanvas.getContext('2d');
  let cfg = null, mode = 'day', quality = 'high', dead = false, paused = false, raf = 0, last = 0, T = 0, sceneId = 0;
  let L = { w: 1, h: 1, dpr: 1, s: 1, ox: 0, oy: 0, u: 1 };
  const mix = { night: 0, burn: 0 }, tgt = { night: 0, burn: 0 };
  const wx = { rain: 0, rainT: 0, manual: 0, lightning: false, auto: false, autoT: 0, autoTimer: 0, autoRaining: false };
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduced = !!(mq && mq.matches), adapt = 1, slowFrames = 0, fastCheck = 0;
  const Qf = () => (quality === 'low' ? .45 : 1) * adapt * (reduced ? .5 : 1);

  /* ---- scene state ---- */
  let M = null;                       // water mask {wm,mw,mh}
  let waterPts = [];                  // flat [x,y,...] image fractions
  const bgs = {};                     // mode -> HTMLImageElement
  let skyPath = null, stars = [], glitter = [], reflDash = [], birds = null, spec = null, clusters = [];
  const flames = [], embersB = [], embersF = [], smokes = [], rainL = [[], [], []], ripples = [], ash = [], bolts = { list: [], flash: 0, seq: [], next: 8 }, thunderQ = [], fogB = [];
  let fireAcc = [], smokeAcc = [];

  /* ---- layout (background-size: cover) ---- */
  const X = x => L.ox + x * BW * L.s, Y = y => L.oy + y * BH * L.s;
  function resize() {
    const r = backCanvas.getBoundingClientRect();
    const w = r.width || backCanvas.clientWidth || (backCanvas.parentElement && backCanvas.parentElement.clientWidth) || 360;
    const h = r.height || backCanvas.clientHeight || (backCanvas.parentElement && backCanvas.parentElement.clientHeight) || 640;
    const dpr = Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1.25 : 2);
    for (const cv of [backCanvas, frontCanvas]) { cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr)); }
    const s = Math.max(w / BW, h / BH);
    L = { w, h, dpr, s, ox: (w - BW * s) / 2, oy: (h - BH * s) / 2, u: BW * s };
    buildSkyPath();
  }
  function skyY(x) {
    const ln = cfg && cfg.sky.line; if (!ln) return .2;
    for (let i = 1; i < ln.length; i++) if (x <= ln[i][0]) { const a = ln[i - 1], b = ln[i], t = (x - a[0]) / (b[0] - a[0] || 1); return lerp(a[1], b[1], clamp(t, 0, 1)); }
    return ln[ln.length - 1][1];
  }
  function buildSkyPath() {
    if (!cfg) return; const p = new Path2D(); p.moveTo(X(0), Y(-.4)); p.lineTo(X(1), Y(-.4));
    const ln = cfg.sky.line; for (let i = ln.length - 1; i >= 0; i--) p.lineTo(X(ln[i][0]), Y(ln[i][1])); p.closePath(); skyPath = p;
  }
  function isWater(x, y) {
    if (!M) return x > .3 && y > .45;
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return false;
    return M.wm[((y * M.mh) | 0) * M.mw + ((x * M.mw) | 0)] > 128;
  }

  /* ---- loading ---- */
  async function loadMask(c) {
    let wm = null, mw = 0, mh = 0;
    try {
      const im = await loadImg(c.base + c.files.mask, true); mw = im.naturalWidth; mh = im.naturalHeight;
      const cv = mkCanvas(mw, mh), x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, mw, mh).data; wm = new Uint8Array(mw * mh); for (let i = 0; i < wm.length; i++) wm[i] = d[i * 4];
    } catch (e) {
      wm = null;
      const g = c.water && c.water.grid; // embedded coarse mask fallback (file:// or CORS)
      if (g) { mh = g.length; mw = g[0].length; wm = new Uint8Array(mw * mh); for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) wm[y * mw + x] = g[y][x] === '1' ? 255 : 0; }
    }
    return wm ? { wm, mw, mh } : null;
  }
  function bgKey() {
    const night = mix.night > .5, burn = mix.burn > .5;
    let k = burn ? (night ? 'burned-night' : 'burned-day') : (night ? 'night' : 'day');
    if (cfg && !cfg.files[k]) k = night ? 'night' : 'day';
    return k;
  }
  function ensureBg(k) {
    if (!cfg || bgs[k] !== undefined || !cfg.files[k]) return; bgs[k] = null;
    loadImg(cfg.base + cfg.files[k], false).then(i => { bgs[k] = i; }).catch(() => { bgs[k] = null; });
  }

  async function setScene(config) {
    const id = ++sceneId;
    const m = await loadMask(config);
    if (id !== sceneId || dead) return;
    cfg = config; for (const k in bgs) delete bgs[k]; M = m; resize(); buildScene(); ensureBg(bgKey());
  }

  function buildScene() {
    const r = rng(cfg.sea.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
    // water sample points
    waterPts = [];
    if (M) { for (let y = 3; y < M.mh; y += 5) for (let x = 3; x < M.mw; x += 5) if (M.wm[y * M.mw + x] > 200) waterPts.push(x / M.mw, y / M.mh); }
    // stars (sky only)
    stars = []; const sc = cfg.sky.stars || 120, mo = cfg.moon;
    for (let i = 0, g = 0; i < sc && g < 4000; g++) {
      const x = r(), y = r() * cfg.sky.maxY; if (y > skyY(x) - .012) continue; if (mo && Math.hypot(x - mo.x, (y - mo.y) * 1.8) < mo.r * 1.8) continue;
      stars.push({ x, y, s: .5 + r() * 1.3, ph: r() * TAU, f: .6 + r() * 2.4, b: r() > .9 }); i++;
    }
    // water glitter: points concentrated around glare centre
    glitter = []; const gc = cfg.water.glitter.count, gl = cfg.water.glare;
    for (let i = 0, g = 0; i < gc && waterPts.length && g < 6000; g++) {
      const k = ((r() * waterPts.length / 2) | 0) * 2, x = waterPts[k], y = waterPts[k + 1], d = Math.hypot(x - gl.x, (y - gl.y) * .8) / gl.r, w = Math.exp(-d * d * .7);
      if (r() > w * .9 + .06) continue; glitter.push({ x, y, ph: r() * TAU, f: 1 + r() * 2.6, s: .6 + r() * 1.2, w }); i++;
    }
    // reflection dashes (restricted to water)
    reflDash = [];
    for (const it of cfg.water.reflections) for (let i = 0, g = 0; i < 16 && g < 200; g++) {
      const x = it.x + (r() - .5) * it.w, y = it.y + (r() - .5) * it.h; if (!isWater(x, y)) continue;
      reflDash.push({ it, x, y, w: .012 + r() * .03, ph: r() * TAU, f: .6 + r() * 1.4 }); i++;
    }
    // fire clusters for heat haze
    clusters = []; const grid = {};
    for (const p of cfg.fire.points) { if (p.lava) continue; const k = ((p.x / .14) | 0) + ',' + ((p.y / .14) | 0); (grid[k] = grid[k] || []).push(p); }
    for (const k in grid) { const a = grid[k]; let x0 = 9, x1 = -9, y0 = 9, y1 = -9, w = 0; for (const p of a) { x0 = Math.min(x0, p.x - p.size); x1 = Math.max(x1, p.x + p.size); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); w += p.size * p.intensity; } clusters.push({ x0: x0 - .02, x1: x1 + .02, y0: y0 - .13, y1: y1 + .01, w }); }
    clusters.sort((a, b) => b.w - a.w); clusters = clusters.slice(0, 4);
    // clear pools
    flames.length = embersB.length = embersF.length = smokes.length = ripples.length = ash.length = 0; rainL.forEach(a => (a.length = 0)); thunderQ.length = 0; bolts.list.length = 0;
    fireAcc = cfg.fire.points.map(() => 0); smokeAcc = cfg.fire.smoke.map(() => 0);
    fogB.length = 0; for (let i = 0; i < 9; i++) fogB.push({ x: r(), y: .3 + r() * .5, s: .6 + r() * .8, v: .004 + r() * .008, a: .5 + r() * .5 });
    birds = { list: [], timer: rnd(.5, 3) };
    spec = buildSpecial(cfg.special, r);
  }

  /* ---- derived weights ---- */
  const W = () => {
    const n = mix.night, b = mix.burn, rn = wx.rain, day = 1 - n;
    return { n, b, rn, day,
      sun: day * (1 - .8 * b) * (1 - .85 * rn), star: n * (1 - .88 * b) * (1 - .9 * rn), moon: n * (1 - .6 * b) * (1 - .8 * rn),
      win: n * (1 - b), winFire: n * b, fire: b * (1 - .35 * rn), smoke: b * (1 - .25 * rn), bird: day * (1 - .85 * b) * (1 - .95 * rn) };
  };
  const wind = () => { const w = cfg.wind || { dir: .4, strength: .5 }; return w.dir * w.strength * (.75 + .5 * n2(T * .12, 7.3)); };
  const flick = () => clamp(.55 + .6 * (n2(T * 8, 1.7) * .6 + n2(T * 17, 4.2) * .4), .45, 1.1);

  /* ---- heat haze: re-draws the background in displaced strips over a feathered region ---- */
  let hz = null, hzx = null;
  function haze(rc, amp, speed, mode) {
    const bg = bgs[bgKey()]; if (!bg || reduced) return;
    const rx = X(rc.x0), ry = Y(rc.y0), rw = X(rc.x1) - rx, rh = Y(rc.y1) - ry; if (rw < 6 || rh < 6) return;
    const hs = L.dpr, cw = Math.ceil(rw * hs), ch = Math.ceil(rh * hs);
    if (!hz) { hz = mkCanvas(1, 1); hzx = hz.getContext('2d'); }
    if (hz.width !== cw || hz.height !== ch) { hz.width = cw; hz.height = ch; }
    hzx.globalCompositeOperation = 'source-over'; hzx.clearRect(0, 0, cw, ch);
    const st = 3, n = Math.ceil(rh / st);
    for (let i = 0; i < n; i++) {
      const f = i / n, dx = (Math.sin(i * .62 + T * speed) + .6 * Math.sin(i * .27 - T * speed * 1.37)) * amp * L.s * (mode === 'v' ? (1 - f * .5) : 1);
      hzx.drawImage(bg, (rx - L.ox - dx) / L.s, (ry + i * st - L.oy) / L.s, rw / L.s, (st + 1) / L.s, 0, i * st * hs, cw, (st + 1) * hs);
    }
    hzx.globalCompositeOperation = 'destination-in';
    let g = hzx.createLinearGradient(0, 0, 0, ch);
    if (mode === 'v') { g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); }
    else { g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.3, 'rgba(0,0,0,1)'); g.addColorStop(.7, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); }
    hzx.fillStyle = g; hzx.fillRect(0, 0, cw, ch);
    g = hzx.createLinearGradient(0, 0, cw, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.38, 'rgba(0,0,0,1)'); g.addColorStop(.62, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    hzx.fillStyle = g; hzx.fillRect(0, 0, cw, ch);
    bx.globalCompositeOperation = 'source-over'; bx.globalAlpha = .4; bx.drawImage(hz, rx, ry, rw, rh); bx.globalAlpha = 1;
  }

  /* ---- sun / moon / stars / birds ---- */
  function drawSun(w) {
    const s = cfg.sun, a = w.sun * s.strength; if (a < .01) return;
    const px = X(s.x), py = Y(s.y), c = s.color, u = L.u;
    bx.globalCompositeOperation = 'lighter';
    const br = .85 + .15 * Math.sin(T * .35);
    bx.globalAlpha = clamp(.2 * s.glow * br * a, 0, 1); bx.drawImage(glow(c[0], c[1], c[2]), px - u * .42, py - u * .42, u * .84, u * .84);
    const base = Math.atan2(Y(.5) - py, X(.3) - px);
    for (let i = 0; i < s.rays; i++) {
      const k = i / (s.rays - 1) - .5, ang = base + k * s.spread + (n2(T * .05 + i * 3.1, 2) - .5) * .09, wd = .022 + .03 * n2(i * 7.7, 1);
      const al = a * (.025 + .05 * n2(T * .11 + i * 2.3, 5)), len = u * (1.35 + .3 * n2(i * 4.1, 9));
      const x1 = px + Math.cos(ang - wd) * len, y1 = py + Math.sin(ang - wd) * len, x2 = px + Math.cos(ang + wd) * len, y2 = py + Math.sin(ang + wd) * len;
      const g = bx.createLinearGradient(px, py, px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${al})`); g.addColorStop(.6, `rgba(${c[0]},${c[1]},${c[2]},${al * .45})`); g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
      bx.globalAlpha = 1; bx.fillStyle = g; bx.beginPath(); bx.moveTo(px, py); bx.lineTo(x1, y1); bx.lineTo(x2, y2); bx.closePath(); bx.fill();
    }
  }
  function drawMoon(w) {
    const m = cfg.moon, a = w.moon * m.glow; if (a < .01) return; const px = X(m.x), py = Y(m.y), r = m.r * L.u, c = m.color;
    bx.globalCompositeOperation = 'lighter'; const br = .9 + .1 * Math.sin(T * .8);
    bx.globalAlpha = .5 * a * br; bx.drawImage(glow(c[0], c[1], c[2]), px - r * 6, py - r * 6, r * 12, r * 12);
    bx.globalAlpha = .2 * a; bx.drawImage(glow(c[0], c[1], c[2]), px - r * 14, py - r * 14, r * 28, r * 28);
  }
  function drawStars(w) {
    if (w.star < .01) return; bx.globalCompositeOperation = 'lighter'; bx.fillStyle = '#dce8ff';
    const cnt = Math.ceil(stars.length * Math.min(1, Qf() + .3));
    for (let i = 0; i < cnt; i++) {
      const s = stars[i], a = w.star * (.25 + .75 * Math.abs(Math.sin(T * s.f + s.ph)));
      const px = X(s.x), py = Y(s.y), r = s.s * L.s * 1.6 + .3; bx.globalAlpha = a; bx.fillRect(px - r / 2, py - r / 2, r, r);
      if (s.b) { bx.globalAlpha = a * .5; bx.fillRect(px - r * 3, py - .4, r * 6, .8); bx.fillRect(px - .4, py - r * 3, .8, r * 6); }
    }
  }
  function bezier(p, t) { const k = 1 - t; return [k * k * k * p[0][0] + 3 * k * k * t * p[1][0] + 3 * k * t * t * p[2][0] + t * t * t * p[3][0], k * k * k * p[0][1] + 3 * k * k * t * p[1][1] + 3 * k * t * t * p[2][1] + t * t * t * p[3][1]]; }
  function drawBirds(dt, w) {
    const bd = cfg.birds; if (!bd || !bd.count) return; const maxF = quality === 'low' ? 2 : 3;
    birds.timer -= dt;
    if (birds.timer <= 0 && birds.list.length < maxF && w.bird > .2) {
      birds.timer = rnd(2.5, 8); const path = bd.paths[(Math.random() * bd.paths.length) | 0], n = 1 + ((Math.random() * Math.min(5, Math.ceil(bd.count / 2))) | 0), depth = rnd(.45, 1.2);
      birds.list.push({ path, t: 0, v: bd.speed * rnd(.8, 1.25) / depth, depth, bs: Array.from({ length: n }, () => ({ ox: rnd(-.04, .05), oy: rnd(-.02, .02), ph: rnd(0, TAU), sp: rnd(7, 11) })) });
    }
    const c = bd.color; bx.globalCompositeOperation = 'source-over'; bx.lineCap = 'round';
    for (let i = birds.list.length - 1; i >= 0; i--) {
      const f = birds.list[i]; f.t += dt * f.v; if (f.t > 1) { birds.list.splice(i, 1); continue; }
      const [fx0, fy0] = bezier(f.path, f.t), [fx1, fy1] = bezier(f.path, Math.min(1, f.t + .02)), slope = Math.atan2((fy1 - fy0) * BH, (fx1 - fx0) * BW);
      const fade = sstep(0, .08, f.t) * (1 - sstep(.9, 1, f.t)) * clamp(w.bird * 1.4, 0, 1);
      const span = (7 + 11 * f.depth) * (L.u / 760);
      for (const b of f.bs) {
        const px = X(fx0 + b.ox * (fx1 >= fx0 ? 1 : -1)), py = Y(fy0 + b.oy + Math.sin(T * .9 + b.ph) * .004) , fl = Math.sin(T * b.sp + b.ph), wy = fl * span * .6;
        bx.save(); bx.translate(px, py); bx.rotate(slope * .35);
        bx.lineWidth = Math.max(1, span * .16); bx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${.92 * fade})`;
        bx.beginPath(); bx.moveTo(-span, -wy); bx.quadraticCurveTo(-span * .5, -span * .5 - wy * .5, 0, 0); bx.quadraticCurveTo(span * .5, -span * .5 - wy * .5, span, -wy); bx.stroke();
        bx.strokeStyle = `rgba(60,70,85,${.25 * fade})`; bx.beginPath(); bx.moveTo(-span * .6, -wy * .6 + 1); bx.quadraticCurveTo(-span * .3, -span * .3 + 1, 0, 1.2); bx.quadraticCurveTo(span * .3, -span * .3 + 1, span * .6, -wy * .6 + 1); bx.stroke();
        bx.restore();
      }
    }
  }

  /* ---- water: glitter + reflections (only where mask says water) ---- */
  function drawWater(w) {
    bx.globalCompositeOperation = 'lighter'; const s = cfg.sun.color, mc = cfg.moon.color, fl = flick();
    const sunA = w.sun * .95 + w.b * w.day * .1, moonA = w.n * (1 - .7 * w.b) * .5;
    const cnt = Math.ceil(glitter.length * Math.min(1, Qf() + .35));
    for (let i = 0; i < cnt; i++) {
      const g = glitter[i], tw = Math.pow(Math.max(0, Math.sin(T * g.f + g.ph)), 6), px = X(g.x), py = Y(g.y), r = (3 + 7 * g.s) * L.s * 1.5 * tw;
      let a = tw * (sunA * (.35 + .65 * g.w)), c = s; if (moonA > .02) { a += tw * moonA * g.w * .8; c = a > 0 && sunA < .1 ? mc : c; }
      if (w.b > .3) { a *= 1 - w.b * .5; if (w.n > .5) { c = [255, 150, 90]; a += tw * g.w * w.fire * .3; } }
      if (a < .02) continue; bx.globalAlpha = clamp(a * (1 - .7 * w.rn), 0, 1); bx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      bx.fillRect(px - r * 2.2, py - .5 * L.s, r * 4.4, 1.1 * L.s + .3); bx.fillRect(px - .5 * L.s, py - r, 1.1 * L.s + .3, r * 2);
      bx.globalAlpha *= .5; bx.beginPath(); bx.arc(px, py, r * .5 + .4, 0, TAU); bx.fill();
    }
    if (w.fire > .02) for (const p of cfg.fire.points) {
      if (!p.shore || !isWater(p.rx, p.ry + .008)) continue;
      const px = X(p.rx), py = Y(p.ry), sz = p.size * L.u;
      for (let k = 0; k < 6; k++) { const ww = sz * (1.6 - k * .18) * (.7 + .5 * n2(T * 3 + k + p.x * 40, 2)), yy = py + k * sz * .34 + Math.sin(T * 2.4 + k + p.x * 30) * sz * .08; bx.globalAlpha = clamp(w.fire * p.intensity * (.5 - k * .06) * (.6 + .4 * fl) * (1 - .5 * w.rn), 0, 1); bx.fillStyle = k < 2 ? '#ffb24a' : '#ff6a22'; bx.fillRect(px + Math.sin(T * 1.7 + k * 1.3) * sz * .3 - ww / 2, yy, ww, 1.8 * L.s + .4); }
    }
    for (const d of reflDash) {
      const src = d.it.source, k = src === 'fire' ? w.fire * (.35 + .65 * w.n) * fl : (w.win + w.winFire * .3) * .9; if (k < .02) continue;
      const px = X(d.x + Math.sin(T * d.f + d.ph) * .006), py = Y(d.y), ww = d.w * L.u * (.6 + .4 * n2(T * 1.2 + d.ph, 3)), c = d.it.color;
      bx.globalAlpha = clamp(k * .5 * (.5 + .5 * Math.sin(T * 2.3 + d.ph * 2)) * (1 - .5 * w.rn), 0, 1); bx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      bx.fillRect(px - ww / 2, py, ww, 1.6 * L.s + .4);
    }
  }

  /* ---- windows ---- */
  function winLevel(win, i) {
    const ph = win.phase + i; let v;
    if (win.kind === 'candle') v = .6 + .3 * n2(T * 7 + ph, i) + .1 * Math.sin(T * 23 + ph);
    else if (win.kind === 'slow') v = sstep(0, 1, clamp(Math.sin(T * .33 + ph * 3) * 2.2 + .55, 0, 1)) * .9 + .1;
    else v = .86 + .1 * Math.sin(T * 1.3 + ph);
    return v;
  }
  function drawWindows(w) {
    if (w.win + w.winFire < .01) return; bx.globalCompositeOperation = 'lighter'; const fl = flick();
    cfg.windows.forEach((win, i) => {
      let lv = winLevel(win, i), c = win.color, a = w.win * lv;
      if (w.winFire > .01) { const fv = clamp(.55 + .6 * n2(T * 9 + i * 5, i * 1.3), .35, 1.1); c = [255, 92, 34]; a = a * (1 - w.b) + w.winFire * fv * fl * .55; }
      if (a < .02) return;
      const px = X(win.x), py = Y(win.y), ww = win.w * L.u, hh = win.h * L.u, gr = Math.max(ww, hh) * (w.winFire > .5 ? 3.4 : 5.5);
      bx.globalAlpha = clamp(a * .55, 0, 1); bx.drawImage(glow(c[0], c[1], c[2]), px - gr, py - gr, gr * 2, gr * 2);
      bx.globalAlpha = clamp(a * .3, 0, 1); bx.fillStyle = `rgb(${c[0]},${Math.min(255, c[1] + 30)},${Math.min(255, c[2] + 20)})`; bx.beginPath(); bx.ellipse(px, py, ww * .4, hh * .4, 0, 0, TAU); bx.fill();
      bx.globalAlpha = clamp(a * .14, 0, 1); bx.drawImage(glow(c[0], c[1], c[2]), px - gr * 1.4, py + hh * .6, gr * 2.8, gr * 1.2);
    });
  }
  function drawFireLight(w) {
    if (w.fire < .02) return; bx.globalCompositeOperation = 'lighter'; const fl = flick(), pts = cfg.fire.points; const k = w.n * .75 + w.day * .1;
    for (let i = 0; i < pts.length; i += (quality === 'low' ? 2 : 1)) {
      const p = pts[i]; if (p.lava) continue; const px = X(p.x), py = Y(p.y), r = p.size * L.u * (5.5 + 2.5 * n2(T * 5 + i, 2)) * (.85 + .3 * fl);
      bx.globalAlpha = clamp(.07 * k * p.intensity * w.fire * (.7 + .5 * n2(T * 6 + i * 2.7, 4)), 0, 1); bx.drawImage(glow(255, 118, 38), px - r, py - r, r * 2, r * 2);
    }
  }

  /* ---- fire / smoke / embers ---- */
  function stepFire(dt, w) {
    const pts = cfg.fire.points, cap = Math.floor(520 * Qf()), u = L.u, wd = wind();
    if (w.fire > .02) for (let i = 0; i < pts.length; i++) {
      const p = pts[i]; if (p.lava) continue; fireAcc[i] += dt * (p.shore ? 9 : 22) * Math.pow(p.size / .04, .8) * p.intensity * w.fire * Qf() * cfg.fire.flameScale;
      while (fireAcc[i] >= 1) { fireAcc[i]--; if (flames.length >= cap) { fireAcc[i] = 0; break; } const rr = p.size * u * rnd(.12, .22); flames.push({ x: X(p.x) + rnd(-.5, .5) * p.size * u * .7, y: Y(p.y) + rnd(-.1, .15) * p.size * u, vy: -rnd(.55, 1.15) * p.size * u * 1.6, r: rr, age: 0, life: rnd(.45, .95), sd: rnd(0, 100) }); }
    }
    for (let i = flames.length - 1; i >= 0; i--) { const f = flames[i]; f.age += dt; if (f.age >= f.life) { flames[i] = flames[flames.length - 1]; flames.pop(); continue; } f.y += f.vy * dt; f.x += ((n2(f.sd + f.y * .02, T * 2.6) - .5) * 2.4 * f.r + wd * 26 * (f.age / f.life)) * dt * 7; }
    // embers
    const ecap = Math.floor(100 * Qf());
    if (w.fire > .05) for (let i = 0; i < pts.length; i++) {
      const p = pts[i]; if (p.lava) continue; if (Math.random() < dt * 3 * p.intensity * w.fire * Qf()) {
        const e = { x: X(p.x) + rnd(-1, 1) * p.size * u * .5, y: Y(p.y), vy: -rnd(.06, .2) * u, ph: rnd(0, TAU), age: 0, life: rnd(1.4, 3.4), s: rnd(.8, 2), vx: wd * u * .05 };
        if (Math.random() < .22 && p.size > .03 && embersF.length < Math.floor(26 * Qf())) { e.s *= 2; e.life *= 1.2; embersF.push(e); } else if (embersB.length < ecap) embersB.push(e);
      }
    }
    for (const arr of [embersB, embersF]) for (let i = arr.length - 1; i >= 0; i--) { const e = arr[i]; e.age += dt; if (e.age > e.life) { arr[i] = arr[arr.length - 1]; arr.pop(); continue; } e.y += e.vy * dt; e.x += (e.vx + Math.sin(T * 3 + e.ph) * .018 * u) * dt; }
    // smoke
    const scap = Math.floor(90 * Qf()), sm = cfg.fire.smoke;
    if (w.smoke > .02) for (let i = 0; i < sm.length; i++) {
      smokeAcc[i] += dt * 2.5 * sm[i].intensity * w.smoke * Qf();
      while (smokeAcc[i] >= 1) { smokeAcc[i]--; if (smokes.length >= scap) { smokeAcc[i] = 0; break; } const s = sm[i]; smokes.push({ x: X(s.x) + rnd(-.01, .01) * u, y: Y(s.y), vy: -rnd(.018, .04) * u, r0: s.size * u * rnd(.45, .7), age: 0, life: rnd(8, 13), sd: rnd(0, 50), v: (Math.random() * 2) | 0, dark: Math.random() < .55 ? 1 : 0, a: s.intensity }); }
    }
    for (let i = smokes.length - 1; i >= 0; i--) { const p = smokes[i]; p.age += dt; if (p.age >= p.life) { smokes[i] = smokes[smokes.length - 1]; smokes.pop(); continue; } const k = p.age / p.life; p.y += p.vy * dt * (1 - k * .5); p.x += (wd * u * .06 * (.4 + k * 2.2) + (n2(p.sd + T * .3, p.y * .003) - .5) * .02 * u) * dt; }
  }
  function drawFire(w) {
    const sp = flameSprites(), P = puffs();
    // smoke
    bx.globalCompositeOperation = 'source-over';
    for (const p of smokes) {
      const k = p.age / p.life, r = p.r0 * (1 + k * 3.2), al = Math.sin(Math.PI * Math.min(1, k * 1.05)) * .55 * p.a * w.smoke;
      const set = p.dark || w.n < .5 ? P.black : P.gray; bx.globalAlpha = clamp(al * (w.n > .5 ? .95 : .8), 0, 1); bx.drawImage(set[p.v], p.x - r, p.y - r * .85, r * 2, r * 1.7);
    }
    if (w.n > .2) { bx.globalCompositeOperation = 'lighter'; for (const p of smokes) { const k = p.age / p.life; if (k > .4) continue; const r = p.r0 * (1 + k * 3.2); bx.globalAlpha = clamp((1 - k / .4) * .35 * w.n * w.smoke, 0, 1); bx.drawImage(P.lit[p.v], p.x - r, p.y - r * .85, r * 2, r * 1.7); } }
    // flames: sculpted tongues (saturated, source-over) that morph between two shapes + hot additive core
    const tg = tongues(), pts = cfg.fire.points, u = L.u, nMax = quality === 'low' ? 2 : 3;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]; if (p.lava || (!p.shore && i % 2 && quality === 'low')) continue; const px = X(p.x), py = Y(p.y), sz = p.size * u, F = w.fire; if (F < .02) continue;
      bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = clamp(.1 * p.intensity * F, 0, 1); bx.drawImage(glow(200, 60, 15), px - sz * 1.8, py - sz * 1.1, sz * 3.6, sz * 2);
      const n = Math.max(2, Math.min(nMax, Math.round(sz / (u * .02))));
      bx.globalCompositeOperation = 'source-over';
      for (let j = 0; j < n; j++) {
        const sd = i * 7.13 + j * 3.7, off = n > 1 ? (j / (n - 1) - .5) * sz * 1.15 : 0, nh = n2(T * 5.5 + sd, j);
        const hgt = sz * (1.25 + .85 * nh) * (.55 + .45 * p.intensity) * (.35 + .65 * F) * (1 - .22 * w.rn) * (j % 2 ? .8 : 1), wid = sz * (.95 + .3 * n2(T * 3 + sd, 2)) * (p.shore ? 1.25 : 1);
        const sway = (n2(T * 1.7 + sd, 5) - .5) * .9 + wind() * .35, m = .5 + .5 * Math.sin(T * (3 + j * .7) + sd), A = tg[(i + j) % tg.length], B = tg[(i + j + 3) % tg.length];
        bx.save(); bx.translate(px + off, py); bx.transform(1, 0, sway, 1, 0, 0);
        bx.globalAlpha = clamp(F * (1 - m) * .85, 0, 1); bx.drawImage(A, -wid / 2, -hgt, wid, hgt);
        bx.globalAlpha = clamp(F * m * .85, 0, 1); bx.drawImage(B, -wid / 2, -hgt, wid, hgt);
        bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = clamp(F * .22 * (.7 + .5 * nh), 0, 1); bx.drawImage(A, -wid * .22, -hgt * .5, wid * .44, hgt * .5);
        bx.globalCompositeOperation = 'source-over'; bx.restore();
      }
    }
    // detached wisps
    bx.globalCompositeOperation = 'lighter'; const fs2 = flameSprites();
    for (const f of flames) { const a = f.age / f.life, idx = Math.min(7, (a * 7.6) | 0), sz = f.r * (1 - .55 * a) * 2; bx.globalAlpha = clamp(Math.pow(1 - a, 1.6) * .3, 0, 1); bx.drawImage(fs2[idx], f.x - sz * .4, f.y - sz * .9, sz * .8, sz * 1.8); }
    // far embers
    for (const e of embersB) drawEmber(bx, e);
  }
  function drawEmber(c, e) {
    const a = 1 - e.age / e.life, px = e.x, py = e.y, r = e.s * L.s * 1.8 * (.5 + a * .5), fl = .6 + .4 * Math.sin(T * 22 + e.ph);
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = clamp(a * fl, 0, 1); c.fillStyle = `rgb(255,${130 + a * 90 | 0},50)`; c.beginPath(); c.arc(px, py, r, 0, TAU); c.fill();
    c.globalAlpha = clamp(a * .35, 0, 1); c.drawImage(glow(255, 120, 40), px - r * 5, py - r * 5, r * 10, r * 10);
  }

  /* ---- special per-sea effects ---- */
  function onLand(x, y) { return !isWater(x, y); }
  function buildSpecial(sp, r) {
    const T0 = sp.type; const S = { back() {}, front() {} };
    const q = () => Qf();
    if (T0 === 'mountain-mist') {
      const bands = Array.from({ length: sp.bands }, () => ({ x: r(), y: sp.yMin + r() * (sp.yMax - sp.yMin), s: .55 + r() * .8, v: sp.speed * (.5 + r()), a: .5 + r() * .5 }));
      S.back = (dt, w) => {
        const al = (sp.dayAlpha * .6 * w.day + sp.nightAlpha * .7 * w.n) * (1 - .5 * w.b); bx.globalCompositeOperation = 'source-over';
        for (const b of bands) { b.x += b.v * dt * (1 + wind() * 2); if (b.x > 1.4) b.x = -.4; if (b.x < -.4) b.x = 1.4; const ww = L.u * b.s * 1.1, hh = ww * .26, px = X(b.x), py = Y(b.y + .01 * Math.sin(T * .15 + b.s * 9)); for (const [spr, k] of [[tintFog(225, 236, 250), w.day], [tintFog(110, 140, 195), w.n]]) { if (k < .02) continue; bx.globalAlpha = clamp(al * b.a * k * .9, 0, 1); bx.drawImage(spr, px - ww / 2, py - hh / 2, ww, hh); } }
      };
    } else if (T0 === 'mirage-sandstorm') {
      const gust = { t: rnd(3, 8), act: 0, pts: [] };
      S.back = (dt, w) => { const k = w.day * (1 - .4 * w.b) * (1 - .6 * w.rn); if (k < .05) return; haze({ x0: sp.mirage.x0, x1: sp.mirage.x1, y0: sp.mirage.y0, y1: sp.mirage.y1 }, sp.mirage.amp * k, 2.6, 'h'); bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = .06 * k; bx.fillStyle = '#fff3d0'; for (let i = 0; i < 4; i++) { const yy = Y(sp.mirage.y0 + (i + .5) / 4 * (sp.mirage.y1 - sp.mirage.y0)) + Math.sin(T * 1.4 + i * 2) * 2; bx.fillRect(X(sp.mirage.x0), yy, X(sp.mirage.x1) - X(sp.mirage.x0), 1.4 * L.s); } };
      S.front = (dt, w) => {
        gust.t -= dt; if (gust.t <= 0 && !gust.act) { gust.act = sp.gust.duration; gust.d = sp.gust.duration; gust.pts = Array.from({ length: Math.floor(sp.gust.count * q()) }, () => ({ x: rnd(-.2, .5), y: rnd(.22, .85), v: rnd(.35, .8), l: rnd(.02, .07) })); }
        if (!gust.act) return; gust.act -= dt; const env = Math.pow(Math.sin(Math.PI * clamp(1 - gust.act / gust.d, 0, 1)), 1.5); if (gust.act <= 0) { gust.act = 0; gust.t = rnd(sp.gust.everyMin, sp.gust.everyMax); return; }
        const c = w.n > .5 ? [150, 170, 205] : sp.gust.color; fx.globalCompositeOperation = 'source-over';
        fx.globalAlpha = .1 * env; fx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; fx.fillRect(X(0), Y(.2), L.u, Y(.6) - Y(.2));
        fx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${sp.gust.alpha * env})`; fx.lineWidth = 1.1 * L.s + .4; fx.beginPath();
        for (const p of gust.pts) { p.x += p.v * dt * (1 + wind() * 2); const px = X(p.x), py = Y(p.y + Math.sin(p.x * 14) * .004); if (isWater(p.x, p.y)) continue; fx.moveTo(px, py); fx.lineTo(px - p.l * L.u, py + 1); } fx.globalAlpha = 1; fx.stroke();
      };
    } else if (T0 === 'lanterns-kites') {
      const lc = sp.lanterns, ln = Array.from({ length: Math.floor(lc.count * q()) + 2 }, () => ({ x: rnd(lc.xMin, lc.xMax), p: Math.random(), v: rnd(.012, .026), sw: rnd(0, TAU), s: rnd(.7, 1.2) }));
      const kites = Array.from({ length: sp.kites.count }, (_, i) => ({ cx: .45 + i * .16, cy: .09 + (i % 2) * .05, ph: rnd(0, TAU), col: sp.kites.colors[i % sp.kites.colors.length], s: rnd(.8, 1.15) }));
      S.back = (dt, w) => {
        const la = w.n * (1 - .6 * w.b) * (1 - .6 * w.rn); bx.globalCompositeOperation = 'lighter';
        if (la > .02) for (const l of ln) { l.p += l.v * dt; if (l.p > 1) { l.p = 0; l.x = rnd(lc.xMin, lc.xMax); } const y = lerp(lc.yStart, lc.yEnd, l.p), x = l.x + Math.sin(T * .6 + l.sw) * .012 + wind() * .05 * l.p, px = X(x), py = Y(y), fl = .8 + .2 * n2(T * 5 + l.sw, 1), fade = sstep(0, .1, l.p) * (1 - sstep(.8, 1, l.p)), z = l.s * L.u * .022, c = lc.color;
          bx.globalAlpha = clamp(la * fade * fl * .6, 0, 1); bx.drawImage(glow(c[0], c[1], c[2]), px - z * 3.2, py - z * 3.2, z * 6.4, z * 6.4); bx.globalAlpha = clamp(la * fade * fl * .95, 0, 1); bx.fillStyle = `rgb(255,${190 + (fl * 50 | 0)},110)`; bx.beginPath(); bx.ellipse(px, py, z * .4, z * .55, 0, 0, TAU); bx.fill(); }
        const ka = w.day * (1 - w.b) * (1 - w.rn); if (ka < .05) return; bx.globalCompositeOperation = 'source-over';
        for (const k of kites) { const x = k.cx + Math.sin(T * .22 + k.ph) * .09 + wind() * .04, y = k.cy + Math.sin(T * .31 + k.ph * 2) * .035, px = X(x), py = Y(y), z = L.u * .034 * k.s, rot = Math.sin(T * .5 + k.ph) * .3 + wind() * .5; bx.save(); bx.translate(px, py); bx.rotate(rot); bx.globalAlpha = ka; bx.fillStyle = `rgb(${k.col.join(',')})`; bx.beginPath(); bx.moveTo(0, -z * 1.25); bx.lineTo(z * .8, 0); bx.lineTo(0, z * 1.55); bx.lineTo(-z * .8, 0); bx.closePath(); bx.fill(); bx.strokeStyle = 'rgba(255,255,255,.55)'; bx.lineWidth = 1; bx.beginPath(); bx.moveTo(0, -z * 1.25); bx.lineTo(0, z * 1.55); bx.moveTo(-z * .8, 0); bx.lineTo(z * .8, 0); bx.stroke(); bx.strokeStyle = `rgb(${k.col.join(',')})`; bx.lineWidth = 1.6; bx.beginPath(); bx.moveTo(0, z * 1.55); for (let j = 1; j <= 7; j++) bx.lineTo(Math.sin(T * 4 + j * .9 + k.ph) * z * .3 * j * .35, z * 1.55 + j * z * .32); bx.stroke(); bx.restore(); bx.strokeStyle = 'rgba(255,255,255,.28)'; bx.lineWidth = 1; bx.globalAlpha = ka; bx.beginPath(); bx.moveTo(px, py + z * 1.5); bx.quadraticCurveTo((px + X(.5)) / 2, (py + Y(.3)) / 2 + 30, X(.5), Y(.3)); bx.stroke(); }
      };
    } else if (T0 === 'fireflies-pollen') {
      const f = sp.fireflies, ff = Array.from({ length: f.count }, () => ({ x: rnd(f.x0, f.x1), y: rnd(f.y0, f.y1), ph: rnd(0, TAU), fq: rnd(.5, 1.4), sd: rnd(0, 99) }));
      const po = Array.from({ length: sp.pollen.count }, () => ({ x: rnd(0, .7), y: rnd(.2, .6), ph: rnd(0, TAU), s: rnd(.8, 1.8), v: rnd(.01, .03) }));
      S.back = (dt, w) => {
        const fa = w.n * (1 - w.b) * (1 - .7 * w.rn); bx.globalCompositeOperation = 'lighter';
        if (fa > .03) { const n = Math.ceil(ff.length * Math.min(1, q() + .3)); for (let i = 0; i < n; i++) { const o = ff[i], x = o.x + (n2(o.sd + T * .12, 1) - .5) * .09, y = o.y + (n2(o.sd + T * .1, 9) - .5) * .06; if (isWater(x, y)) continue; const b = Math.pow(Math.max(0, Math.sin(T * o.fq * 2 + o.ph)), 3), px = X(x), py = Y(y), z = L.u * .014; bx.globalAlpha = clamp(fa * b * .9, 0, 1); bx.drawImage(glow(f.color[0], f.color[1], f.color[2]), px - z, py - z, z * 2, z * 2); bx.globalAlpha = clamp(fa * b, 0, 1); bx.fillStyle = '#f4ffc8'; bx.fillRect(px - 1, py - 1, 2, 2); } }
        const pa = w.day * (1 - w.b) * (1 - .8 * w.rn); if (pa > .03) { const n = Math.ceil(po.length * Math.min(1, q() + .3)); for (let i = 0; i < n; i++) { const o = po[i]; o.x += (o.v + wind() * .02) * dt; o.y += Math.sin(T * .8 + o.ph) * .004 * dt * 10; if (o.x > .85) { o.x = -.02; o.y = rnd(.2, .6); } if (isWater(o.x, o.y)) continue; const tw = .5 + .5 * Math.sin(T * 2.2 + o.ph); bx.globalAlpha = clamp(pa * (.25 + .5 * tw), 0, 1); bx.fillStyle = `rgb(${sp.pollen.color.join(',')})`; bx.beginPath(); bx.arc(X(o.x), Y(o.y), o.s * L.s * 1.2, 0, TAU); bx.fill(); } }
      };
    } else if (T0 === 'eiffel-sparkle') {
      const tw = sp.tower.points, sh = { t: rnd(3, 6), act: 0, d: 0 }, bc = sp.beacon;
      S.back = (dt, w) => {
        const nk = w.n * (1 - w.b) * (1 - .7 * w.rn), dk = w.day * (1 - w.b) * (1 - w.rn) * .25; sh.t -= dt; if (sh.t <= 0 && !sh.act) { sh.act = sp.sparkle.duration; sh.d = sh.act; } if (sh.act > 0) { sh.act -= dt; if (sh.act <= 0) { sh.act = 0; sh.t = rnd(sp.sparkle.everyMin, sp.sparkle.everyMax); } }
        const env = sh.act > 0 ? Math.sin(Math.PI * (1 - sh.act / sh.d)) : 0; bx.globalCompositeOperation = 'lighter';
        if (nk > .02) {
          bx.save(); if (skyPath) bx.clip(skyPath); const px = X(bc.x), py = Y(bc.y), len = bc.length * L.u, ang = -Math.PI / 2 + Math.sin(T * bc.speed) * 1.15;
          for (const o of [0, Math.PI]) { const a2 = ang + o * 0, wd = .045; const g = bx.createLinearGradient(px, py, px + Math.cos(a2) * len, py + Math.sin(a2) * len); g.addColorStop(0, `rgba(${bc.color.join(',')},${.34 * nk})`); g.addColorStop(1, `rgba(${bc.color.join(',')},0)`); bx.globalAlpha = 1; bx.fillStyle = g; bx.beginPath(); bx.moveTo(px, py); bx.lineTo(px + Math.cos(a2 - wd) * len, py + Math.sin(a2 - wd) * len); bx.lineTo(px + Math.cos(a2 + wd) * len, py + Math.sin(a2 + wd) * len); bx.closePath(); bx.fill(); }
          bx.restore(); bx.globalAlpha = .45 * nk * (.8 + .2 * Math.sin(T * 3)); bx.drawImage(glow(255, 230, 170), px - L.u * .03, py - L.u * .03, L.u * .06, L.u * .06);
        }
        const k = Math.max(nk * (.25 + env * .75), dk); if (k < .02) return; const n = Math.ceil(tw.length * Math.min(1, q() + .3));
        for (let i = 0; i < n; i++) { const p = tw[i], ph = (i * 2.399) % TAU, b = Math.pow(Math.max(0, Math.sin(T * (env > .05 ? 9 : 1.4) + ph)), 10); if (b < .05) continue; const px = X(p[0]), py = Y(p[1]), z = L.u * .005 * (1 + env); bx.globalAlpha = clamp(k * b, 0, 1); bx.fillStyle = '#fff6d8'; bx.fillRect(px - z, py - .5, z * 2, 1); bx.fillRect(px - .5, py - z, 1, z * 2); }
      };
    } else if (T0 === 'pyramid-aura') {
      const sh = { t: rnd(3, 7), a: 0, x: 0, y: 0, dx: 0, dy: 0, d: .8 }, dust = Array.from({ length: 36 }, () => ({ x: rnd(.02, .6), y: rnd(.22, .5), ph: rnd(0, TAU), f: rnd(.6, 1.8) }));
      S.back = (dt, w) => {
        const dk = w.day * (1 - .5 * w.b) * (1 - .6 * w.rn);
        if (dk > .05) { haze({ x0: sp.shimmer.x0, x1: sp.shimmer.x1, y0: sp.shimmer.y0, y1: sp.shimmer.y1 }, sp.shimmer.amp * dk, 2.2, 'h'); bx.globalCompositeOperation = 'lighter'; for (const d of dust) { if (isWater(d.x, d.y)) continue; const b = Math.pow(Math.max(0, Math.sin(T * d.f + d.ph)), 12); if (b < .05) continue; bx.globalAlpha = clamp(b * dk * .8, 0, 1); bx.fillStyle = '#fff0b8'; const z = 2.2 * L.s; bx.fillRect(X(d.x) - z, Y(d.y) - .5, z * 2, 1); bx.fillRect(X(d.x) - .5, Y(d.y) - z, 1, z * 2); } }
        const nk = w.n * (1 - w.b) * (1 - .8 * w.rn); if (nk < .03) return; bx.globalCompositeOperation = 'lighter'; const ac = sp.aura.color;
        for (const p of sp.aura.points) { const r = L.u * .05, px = X(p[0]), py = Y(p[1]); bx.globalAlpha = clamp(.28 * nk * (.7 + .3 * Math.sin(T * .9 + p[0] * 20)), 0, 1); bx.drawImage(glow(ac[0], ac[1], ac[2]), px - r, py - r, r * 2, r * 2); }
        sh.t -= dt; if (sh.t <= 0 && sh.a <= 0) { sh.a = sh.d; sh.x = rnd(.1, .8); sh.y = rnd(.02, .12); const an = rnd(.35, .75) * (Math.random() < .5 ? 1 : -1) + Math.PI / 2; sh.dx = Math.cos(an); sh.dy = Math.sin(an); sh.t = rnd(sp.shooting.everyMin, sp.shooting.everyMax); }
        if (sh.a > 0) { sh.a -= dt; const k = 1 - sh.a / sh.d, hx = sh.x + sh.dx * k * .38, hy = sh.y + sh.dy * k * .2, tx = hx - sh.dx * .1, ty = hy - sh.dy * .05, g = bx.createLinearGradient(X(hx), Y(hy), X(tx), Y(ty)); g.addColorStop(0, `rgba(255,255,255,${nk})`); g.addColorStop(1, 'rgba(255,255,255,0)'); if (hy < skyY(hx) - .01) { bx.globalAlpha = Math.sin(Math.PI * k); bx.strokeStyle = g; bx.lineWidth = 1.6 * L.s + .5; bx.beginPath(); bx.moveTo(X(hx), Y(hy)); bx.lineTo(X(tx), Y(ty)); bx.stroke(); } }
      };
    } else if (T0 === 'eruption-ash') {
      const bombs = [], er = sp.eruption, ac = sp.ash, ashp = Array.from({ length: Math.floor(ac.count * q()) + 8 }, () => ({ x: rnd(0, 1), y: rnd(0, 1), v: rnd(.02, .07), ph: rnd(0, TAU), s: rnd(.8, 2.2) })), eT = { t: rnd(1, 3) };
      S.back = (dt, w) => {
        bx.globalCompositeOperation = 'lighter'; const lc = sp.lavaGlow.color;
        for (const c of sp.craters) { const px = X(c.x), py = Y(c.y), r = L.u * .1 * c.size * (.85 + .3 * n2(T * 1.3 + c.x * 9, 3)); bx.globalAlpha = clamp((.32 + .18 * w.b) * (1 - .4 * w.rn), 0, 1); bx.drawImage(glow(lc[0], lc[1], lc[2]), px - r, py - r, r * 2, r * 2); }
        const k = (.35 + .35 * w.n + .2 * w.b) * (1 - .4 * w.rn), pts = cfg.fire.points;
        for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (!p.lava) continue; const r = L.u * .03 * (.8 + .5 * n2(T * 1.6 + i, 2)), px = X(p.x), py = Y(p.y); bx.globalAlpha = clamp(k * p.intensity * (.5 + .5 * n2(T * .9 + i * 3, 1)), 0, 1); bx.drawImage(glow(lc[0], lc[1], lc[2]), px - r, py - r, r * 2, r * 2); }
        eT.t -= dt; if (eT.t <= 0) { eT.t = rnd(er.everyMin, er.everyMax); const c = sp.craters[(Math.random() * sp.craters.length) | 0], n = Math.floor(er.count * q() * c.size) + 4; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + rnd(-.65, .65), v = rnd(.22, .55) * c.size * L.u; bombs.push({ x: X(c.x), y: Y(c.y), vx: Math.cos(a) * v + wind() * L.u * .05, vy: Math.sin(a) * v, age: 0, life: rnd(1.6, 3.2), s: rnd(1.2, 3) }); } }
        for (let i = bombs.length - 1; i >= 0; i--) { const b = bombs[i]; b.age += dt; if (b.age > b.life) { bombs.splice(i, 1); continue; } b.vy += er.gravity * L.u * dt; b.x += b.vx * dt; b.y += b.vy * dt; const a = 1 - b.age / b.life; bx.globalAlpha = clamp(a, 0, 1); bx.fillStyle = `rgb(255,${120 + a * 100 | 0},40)`; bx.beginPath(); bx.arc(b.x, b.y, b.s * L.s * 1.6, 0, TAU); bx.fill(); bx.globalAlpha = a * .5; bx.strokeStyle = 'rgba(255,140,50,.8)'; bx.lineWidth = b.s * L.s; bx.beginPath(); bx.moveTo(b.x, b.y); bx.lineTo(b.x - b.vx * .05, b.y - b.vy * .05); bx.stroke(); }
      };
      S.front = (dt, w) => {
        fx.globalCompositeOperation = 'source-over'; const n = Math.ceil(ashp.length * Math.min(1, q() + .3)), a0 = .5 * (1 + .3 * w.b) * (1 - .5 * w.rn); fx.fillStyle = `rgb(${ac.color.join(',')})`;
        for (let i = 0; i < n; i++) { const p = ashp[i]; p.y += p.v * dt; p.x += (wind() * .05 + Math.sin(T * .6 + p.ph) * .01) * dt; if (p.y > 1.05) { p.y = -.03; p.x = rnd(0, 1); } if (p.x > 1.05) p.x = -.03; if (p.x < -.05) p.x = 1.03; fx.globalAlpha = a0 * (w.n > .5 ? .6 : 1); fx.beginPath(); fx.arc(X(p.x), Y(p.y), p.s * L.s * 1.5, 0, TAU); fx.fill(); }
      };
    } else if (T0 === 'snow-aurora') {
      const sn = Array.from({ length: Math.floor(sp.snow.count * q()) + 10 }, () => ({ x: rnd(0, 1), y: rnd(0, 1), z: rnd(.35, 1), ph: rnd(0, TAU) })), au = sp.aurora;
      S.back = (dt, w) => {
        const ak = w.n * (1 - w.b) * (1 - .8 * w.rn) * au.strength; if (ak < .03) return; bx.save(); if (skyPath) bx.clip(skyPath); bx.globalCompositeOperation = 'lighter'; const N = quality === 'low' ? 34 : 64, sw = L.u / N + 1;
        for (let b = 0; b < au.bands; b++) { const spr = auroraSprite(au.colors[b % au.colors.length]); for (let i = 0; i < N; i++) { const fx0 = i / N, n = n2(fx0 * 4 + b * 9 + T * .09, b * 3.3), y0 = au.y0 + .03 + b * .035 + (n - .5) * .07, h = (.06 + .1 * n2(fx0 * 7 + T * .22 + b * 5, 2.1)) * BH * L.s; bx.globalAlpha = clamp(ak * .42 * (.4 + .6 * n2(fx0 * 3 + T * .15, b + 7)), 0, 1); bx.drawImage(spr, X(fx0), Y(y0), sw, h); } }
        bx.restore();
      };
      S.front = (dt, w) => {
        fx.globalCompositeOperation = 'source-over'; const k = (1 - w.b) * (1 - .3 * w.rn); if (k < .03) return; const n = Math.ceil(sn.length * Math.min(1, q() + .3)); fx.fillStyle = '#ffffff';
        for (let i = 0; i < n; i++) { const p = sn[i]; p.y += (.045 + .09 * p.z) * dt; p.x += (wind() * .06 * p.z + Math.sin(T * .7 + p.ph) * .008 * p.z) * dt; if (p.y > 1.03) { p.y = -.03; p.x = rnd(0, 1); } if (p.x > 1.03) p.x = -.03; if (p.x < -.03) p.x = 1.03; fx.globalAlpha = k * (.4 + .5 * p.z); fx.beginPath(); fx.arc(X(p.x), Y(p.y), (.8 + 1.7 * p.z) * L.s * 1.3, 0, TAU); fx.fill(); }
      };
    }
    return S;
  }

  /* ---- rain / fog / lightning (front) ---- */
  function stepWeather(dt) {
    if (wx.auto) {
      wx.autoTimer -= dt;
      if (wx.autoTimer <= 0) { if (wx.autoRaining) { wx.autoRaining = false; wx.autoT = 0; wx.autoTimer = rnd(25, 80); } else { wx.autoRaining = true; wx.autoT = rnd(.25, 1); wx.autoTimer = rnd(18, 55); } }
      if (wx.autoRaining && Math.random() < dt * .04) wx.autoT = clamp(wx.autoT + rnd(-.3, .3), .2, 1);
      wx.rainT = wx.autoT;
    } else wx.rainT = wx.manual;
    wx.rain += (wx.rainT - wx.rain) * Math.min(1, dt * (wx.rainT > wx.rain ? .8 : .55)); if (wx.rainT === 0 && wx.rain < .004) wx.rain = 0;
  }
  function makeBolt() {
    const x0 = rnd(.15, .85), segs = [], go = (px, py, ang, len, d) => { const pts = [[px, py]]; let x = px, y = py; while (y < py + len) { x += Math.sin(ang) * .012 + rnd(-.012, .012); y += rnd(.012, .024); pts.push([x, y]); } segs.push(pts); if (d < 2) for (let i = 0; i < 2; i++) { const k = pts[(pts.length * rnd(.3, .8)) | 0]; go(k[0], k[1], rnd(-.9, .9), len * .38, d + 1); } };
    go(x0, -.02, rnd(-.2, .2), Math.min(.3, skyY(x0) + .08) * rnd(.8, 1.1), 0); return segs;
  }
  function strike() {
    bolts.list = makeBolt(); bolts.seq = [{ t: 0, a: 1 }, { t: .09, a: .15 }, { t: .15, a: .9 }, { t: .3, a: .0 }]; bolts.age = 0; bolts.int = rnd(.6, 1);
    thunderQ.push({ t: rnd(.35, 1.6), i: bolts.int });
  }
  function drawFront(dt, w) {
    const rn = wx.rain, u = L.u, Qx = Qf();
    // ash for burned modes (non-volcano handled generically)
    if (w.b > .05 && cfg.special.type !== 'eruption-ash') {
      const want = Math.floor(40 * Qx * w.b); while (ash.length < want) ash.push({ x: rnd(0, 1), y: rnd(-.1, 1), v: rnd(.015, .05), ph: rnd(0, TAU), s: rnd(.8, 2.2) });
      fx.globalCompositeOperation = 'source-over'; fx.fillStyle = w.n > .5 ? '#2a2a30' : '#3a3836';
      for (const p of ash) { p.y += p.v * dt; p.x += (wind() * .05 + Math.sin(T * .6 + p.ph) * .01) * dt; if (p.y > 1.05) { p.y = -.03; p.x = rnd(0, 1); } if (p.x > 1.05) p.x = -.03; if (p.x < -.05) p.x = 1.03; fx.globalAlpha = .5 * w.b; fx.beginPath(); fx.arc(X(p.x), Y(p.y), p.s * L.s * 1.5, 0, TAU); fx.fill(); }
    }
    spec.front(dt, w);
    // near sparks
    for (const e of embersF) drawEmber(fx, e);
    if (rn < .004) { ripples.length = 0; return; }
    // fog + darkening
    fx.globalCompositeOperation = 'source-over'; const fc = w.n > .5 ? (w.b > .5 ? [90, 80, 85] : [70, 90, 125]) : (w.b > .5 ? [150, 138, 130] : [190, 202, 215]), fs = tintFog(fc[0], fc[1], fc[2]);
    for (const f of fogB) { f.x += f.v * dt * (1 + wind() * 2); if (f.x > 1.5) f.x = -.5; if (f.x < -.5) f.x = 1.5; const ww = u * f.s * 1.6; fx.globalAlpha = clamp(rn * .34 * f.a, 0, 1); fx.drawImage(fs, X(f.x) - ww / 2, Y(f.y) - ww * .17, ww, ww * .38); }
    fx.globalAlpha = rn * (w.n > .5 ? .28 : .34); fx.fillStyle = w.n > .5 ? '#04080f' : '#0c1624'; fx.fillRect(0, 0, L.w, L.h);
    // streaks
    const spd = [1650, 1100, 700], len = [44, 26, 14], lw = [1.7, 1.15, .75], al = [.5, .38, .26], mx = [70, 150, 240], tilt = .2 + wind() * .55 + (n2(T * .3, 4) - .5) * .12, sc = L.h / 900;
    const nightK = w.n > .5 ? .7 : 1;
    for (let z = 0; z < 3; z++) {
      const arr = rainL[z], want = Math.floor(mx[z] * Math.pow(rn, 1.05) * Qx); while (arr.length < want) arr.push({ x: rnd(-.2, 1.2), y: rnd(0, 1) }); if (arr.length > want) arr.length = want;
      fx.strokeStyle = `rgba(205,222,238,${al[z] * nightK * Math.min(1, rn * 1.6)})`; fx.lineWidth = lw[z] * Math.max(.8, L.s * 1.2); fx.globalAlpha = 1; fx.beginPath();
      const vy = spd[z] * sc / L.h * (.9 + rn * .2), ll = len[z] * sc;
      for (const p of arr) { p.y += vy * dt; p.x += vy * dt * tilt * L.h / L.w; if (p.y > 1.04) { p.y = rnd(-.1, -.01); p.x = rnd(-.25, 1.1); } if (p.x > 1.2) p.x -= 1.4; const px = p.x * L.w, py = p.y * L.h; fx.moveTo(px, py); fx.lineTo(px - tilt * ll, py - ll); }
      fx.stroke();
    }
    // ripples on water only
    if (waterPts.length) { let nr = dt * rn * 55 * Qx; while (nr > 0) { if (Math.random() < Math.min(1, nr) && ripples.length < 160) { const k = ((Math.random() * waterPts.length / 2) | 0) * 2; ripples.push({ x: waterPts[k], y: waterPts[k + 1], age: 0, life: rnd(.7, 1.2) }); } nr--; } }
    fx.strokeStyle = '#e6f1ff'; fx.lineWidth = 1 * Math.max(.8, L.s * 1.2);
    for (let i = ripples.length - 1; i >= 0; i--) { const p = ripples[i]; p.age += dt; const k = p.age / p.life; if (k >= 1) { ripples[i] = ripples[ripples.length - 1]; ripples.pop(); continue; } const sz = (.004 + .016 * (p.y)) * u * (.4 + k), a = (1 - k) * .6; fx.globalAlpha = a; fx.beginPath(); fx.ellipse(X(p.x), Y(p.y), sz, sz * .36, 0, 0, TAU); fx.stroke(); if (k > .25) { fx.globalAlpha = a * .7; fx.beginPath(); fx.ellipse(X(p.x), Y(p.y), sz * .55, sz * .2, 0, 0, TAU); fx.stroke(); } }
    // lightning
    if (wx.lightning === true && rn > .35) { bolts.next -= dt; if (bolts.next <= 0) { bolts.next = rnd(5, 14) / (.5 + rn); strike(); } }
    if (bolts.list.length) {
      bolts.age += dt; let a = 0; for (let i = 0; i < bolts.seq.length - 1; i++) { const s0 = bolts.seq[i], s1 = bolts.seq[i + 1]; if (bolts.age >= s0.t && bolts.age < s1.t) a = lerp(s0.a, s1.a, (bolts.age - s0.t) / (s1.t - s0.t)); }
      if (bolts.age > .5) bolts.list = []; else {
        const k = a * bolts.int * (reduced ? .4 : 1);
        const g = fx.createLinearGradient(0, Y(0), 0, Y(.4)); g.addColorStop(0, `rgba(215,228,255,${.7 * k})`); g.addColorStop(1, 'rgba(215,228,255,0)'); fx.globalCompositeOperation = 'lighter'; fx.globalAlpha = 1; fx.fillStyle = g; fx.fillRect(0, 0, L.w, Y(.4)); fx.fillStyle = `rgba(190,210,255,${.1 * k})`; fx.fillRect(0, 0, L.w, L.h);
        if (!reduced) { fx.strokeStyle = `rgba(240,245,255,${Math.min(1, k * 1.2)})`; fx.shadowColor = '#9bbcff'; fx.shadowBlur = 16; fx.lineWidth = 2 * Math.max(1, L.s * 1.4); for (const s of bolts.list) { fx.beginPath(); s.forEach((p, i) => fx[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); fx.stroke(); } fx.shadowBlur = 0; }
      }
    }
    for (let i = thunderQ.length - 1; i >= 0; i--) { thunderQ[i].t -= dt; if (thunderQ[i].t <= 0) { const q = thunderQ.splice(i, 1)[0]; if (onThunder) try { onThunder({ intensity: q.i }); } catch (e) { /* game callback must not break fx */ } } }
  }

  /* ---- main loop ---- */
  function frame(now) {
    if (dead) return; raf = requestAnimationFrame(frame);
    if (paused || document.hidden || !cfg || !spec) { last = now; return; }
    let dt = Math.min(.05, (now - last) / 1000); last = now; if (dt <= 0) return;
    // adaptive quality: drop particle budgets if the device is slow
    fastCheck += dt; slowFrames += dt > .024 ? 1 : 0; if (fastCheck > 3) { if (slowFrames > 60 * 3 * .35 && adapt > .4) adapt = Math.max(.4, adapt - .2); fastCheck = 0; slowFrames = 0; }
    T += dt; const k = Math.min(1, dt / 1.4);
    mix.night += clamp(tgt.night - mix.night, -k, k); mix.burn += clamp(tgt.burn - mix.burn, -k, k);
    stepWeather(dt); ensureBg(bgKey());
    const w = W();
    for (const [c] of [[bx], [fx]]) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    stepFire(dt, w);
    // ---- back layer ----
    if (w.fire > .05 && quality === 'high') for (const c of clusters) haze(c, 3.2 * w.fire, 5, 'v');
    spec.back(dt, w);
    drawSun(w); drawMoon(w); drawStars(w); drawBirds(dt, w); drawWater(w); drawWindows(w); drawFireLight(w); drawFire(w);
    bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over';
    // ---- front layer ----
    drawFront(dt, w);
    fx.globalAlpha = 1; fx.globalCompositeOperation = 'source-over'; fx.shadowBlur = 0;
  }
  function start() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); }

  /* ---- listeners ---- */
  const onVis = () => { last = performance.now(); };
  const onRM = () => { reduced = !!(mq && mq.matches); };
  const onWin = () => resize();
  document.addEventListener('visibilitychange', onVis); window.addEventListener('resize', onWin);
  if (mq && mq.addEventListener) mq.addEventListener('change', onRM);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null; if (ro) ro.observe(backCanvas);
  resize(); start();

  return {
    setScene,
    setMode(m) { if (!MODES.includes(m)) return; mode = m; tgt.night = m.endsWith('night') ? 1 : 0; tgt.burn = m.startsWith('burned') ? 1 : 0; ensureBg(bgKey()); if (cfg && cfg.files[m] === null) ensureBg(m.endsWith('night') ? 'night' : 'day'); },
    setWeather(o = {}) {
      if ('rain' in o) wx.manual = clamp(+o.rain || 0, 0, 1);
      if ('auto' in o) { wx.auto = !!o.auto; if (wx.auto) { wx.autoTimer = rnd(2, 6); wx.autoRaining = false; wx.autoT = 0; } }
      if ('lightning' in o) { if (o.lightning === 'now') { if (cfg) strike(); } else wx.lightning = !!o.lightning; }
    },
    setQuality(q) { quality = q === 'low' ? 'low' : 'high'; adapt = 1; resize(); if (cfg) buildScene(); },
    resize, pause() { paused = true; }, resume() { paused = false; last = performance.now(); },
    destroy() { dead = true; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('resize', onWin); if (mq && mq.removeEventListener) mq.removeEventListener('change', onRM); if (ro) ro.disconnect(); bx.clearRect(0, 0, backCanvas.width, backCanvas.height); fx.clearRect(0, 0, frontCanvas.width, frontCanvas.height); }
  };
}
