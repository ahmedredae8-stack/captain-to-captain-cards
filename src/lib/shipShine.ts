/**
 * shipShine.ts — محرك اللمعة الذكية للسفن.
 *
 * الفكرة: المحرك لا يفرض لونًا ثابتًا. يقرأ بكسلات صورة السفينة (الشفافة) ويحدد خاماتها:
 * ذهب، برونز، فضة/لؤلؤ، كريستال أزرق، جمشت بنفسجي، زمرد، ياقوت أحمر، فوانيس مضيئة، طاقة ظلام،
 * ثم يبني "خريطة لمعة" ملوّنة بلون كل بكسل نفسه. لذلك:
 *   - السفينة التي لا تحتوي ذهبًا لن يظهر عليها بريق ذهبي أبدًا.
 *   - الكريستال يلمع بلونه، والفضة تلمع أبيض باردًا، والخشب يأخذ لمعة ورنيش خفيفة فقط.
 * التحليل يتم مرة واحدة لكل صورة ويُحفظ في الذاكرة، والرسم يتم بحلقة واحدة مشتركة (30 إطارًا/ث)
 * تتوقف تلقائيًا عند إخفاء الصفحة.
 */

export type Material =
  | "gold" | "bronze" | "silver" | "crystal" | "amethyst" | "emerald" | "ruby" | "glow" | "void" | "varnish";

export const MATERIAL_LABEL: Record<Material, string> = {
  gold: "ذهب ملكي",
  bronze: "برونز ونحاس",
  silver: "فضة ولؤلؤ",
  crystal: "كريستال جليدي",
  amethyst: "جمشت بنفسجي",
  emerald: "زمرد",
  ruby: "ياقوت أحمر",
  glow: "فوانيس وأحجار مضيئة",
  void: "طاقة الظلام",
  varnish: "ورنيش الخشب",
};

type RGB = [number, number, number];

type ShineStyle = {
  /** مدة دورة شعاع الضوء بالثواني */
  sweepEvery: number;
  /** عرض الشعاع كنسبة من عرض السفينة */
  sweepWidth: number;
  sweepAlpha: number;
  /** توهج الخامات الأساسي */
  baseAlpha: number;
  basePulse: number;
  /** شكل البريق */
  spark: "star4" | "star6" | "flare" | "mote";
  sparkScale: number;
  sparkCount: number;
  /** هالة حول حواف السفينة */
  rimAlpha: number;
  rimColor: RGB;
  /** ألوان متغيرة كالمنشور (للكريستال) */
  prismatic: boolean;
};

export type Spark = { x: number; y: number; size: number; period: number; phase: number; sprite: HTMLCanvasElement };

/** خيط ضوء يسيل داخل خامة السفينة اللامعة نفسها (مثل الذهب المنصهر في معاينة الإدارة). */
export type Stream = { pts: Float32Array; n: number; r: number; spd: number; ph: number; f: number; f2: number; fp: number; color: RGB };

export type ShineProfile = {
  src: string;
  /** حجم خريطة التحليل بالبكسل (نفس نسبة الصورة الأصلية) */
  w: number;
  h: number;
  mask: HTMLCanvasElement;
  soft: HTMLCanvasElement;
  /** قناع البكسلات التي يسيل فيها الضوء (الخامات اللامعة فقط) */
  flow: HTMLCanvasElement | null;
  streams: Stream[];
  rim: HTMLCanvasElement | null;
  sparks: Spark[];
  mix: Record<Material, number>;
  dominant: Material;
  secondary: Material | null;
  /** حدود السفينة داخل الصورة (0..1) */
  bbox: [number, number, number, number];
  style: ShineStyle;
  tainted: boolean;
  work: HTMLCanvasElement;
  workSoft: HTMLCanvasElement;
};

const MATERIALS: Material[] = ["gold", "bronze", "silver", "crystal", "amethyst", "emerald", "ruby", "glow", "void", "varnish"];

const BASE_STYLE: Record<Material, ShineStyle> = {
  gold:     { sweepEvery: 3.6, sweepWidth: 0.16, sweepAlpha: 1.0,  baseAlpha: 0.20, basePulse: 0.10, spark: "star4", sparkScale: 1.0,  sparkCount: 22, rimAlpha: 0,    rimColor: [255, 200, 90],  prismatic: false },
  bronze:   { sweepEvery: 4.2, sweepWidth: 0.15, sweepAlpha: 0.75, baseAlpha: 0.13, basePulse: 0.08, spark: "star4", sparkScale: 0.8,  sparkCount: 14, rimAlpha: 0,    rimColor: [255, 160, 90],  prismatic: false },
  silver:   { sweepEvery: 3.1, sweepWidth: 0.10, sweepAlpha: 0.95, baseAlpha: 0.10, basePulse: 0.06, spark: "star4", sparkScale: 0.95, sparkCount: 20, rimAlpha: 0.12, rimColor: [210, 230, 255], prismatic: false },
  crystal:  { sweepEvery: 4.6, sweepWidth: 0.20, sweepAlpha: 0.80, baseAlpha: 0.26, basePulse: 0.16, spark: "star6", sparkScale: 1.1,  sparkCount: 26, rimAlpha: 0.32, rimColor: [120, 210, 255], prismatic: true },
  amethyst: { sweepEvery: 4.8, sweepWidth: 0.19, sweepAlpha: 0.80, baseAlpha: 0.26, basePulse: 0.18, spark: "star6", sparkScale: 1.05, sparkCount: 24, rimAlpha: 0.36, rimColor: [190, 110, 255], prismatic: true },
  emerald:  { sweepEvery: 4.2, sweepWidth: 0.17, sweepAlpha: 0.80, baseAlpha: 0.20, basePulse: 0.12, spark: "star4", sparkScale: 0.95, sparkCount: 18, rimAlpha: 0.18, rimColor: [90, 240, 170],  prismatic: false },
  ruby:     { sweepEvery: 4.0, sweepWidth: 0.16, sweepAlpha: 0.80, baseAlpha: 0.22, basePulse: 0.14, spark: "star4", sparkScale: 0.95, sparkCount: 16, rimAlpha: 0.16, rimColor: [255, 90, 110],  prismatic: false },
  glow:     { sweepEvery: 5.0, sweepWidth: 0.14, sweepAlpha: 0.55, baseAlpha: 0.34, basePulse: 0.24, spark: "flare", sparkScale: 1.0,  sparkCount: 20, rimAlpha: 0.10, rimColor: [255, 220, 150], prismatic: false },
  void:     { sweepEvery: 6.0, sweepWidth: 0.24, sweepAlpha: 0.60, baseAlpha: 0.30, basePulse: 0.26, spark: "mote",  sparkScale: 1.0,  sparkCount: 22, rimAlpha: 0.55, rimColor: [150, 60, 255],  prismatic: false },
  varnish:  { sweepEvery: 5.2, sweepWidth: 0.22, sweepAlpha: 0.38, baseAlpha: 0.00, basePulse: 0.00, spark: "flare", sparkScale: 0.7,  sparkCount: 8,  rimAlpha: 0,    rimColor: [255, 225, 180], prismatic: false },
};

/* ───────────────────────── أدوات ───────────────────────── */

const isBrowser = typeof window !== "undefined" && typeof document !== "undefined";
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function hueOf(r: number, g: number, b: number, max: number, min: number) {
  const d = max - min;
  if (d <= 0) return 0;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** لون اللمعة = لون البكسل نفسه مُضاء ومُشبع قليلاً، ثم ممزوج بالأبيض للبريق. */
function glintColor(r: number, g: number, b: number, whiten: number): RGB {
  const m = Math.max(r, g, b, 1);
  const k = 255 / m;
  const R = r * k, G = g * k, B = b * k;
  return [R + (255 - R) * whiten, G + (255 - G) * whiten, B + (255 - B) * whiten];
}

function loadImage(src: string, anonymous: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (anonymous && /^https?:/i.test(src) && !src.startsWith(location.origin)) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image_failed"));
    img.src = src;
  });
}

/** رسمة بريق جاهزة (تُرسم مرة واحدة لكل شرارة ثم تُعاد كل إطار بسرعة). */
function sparkSprite(color: RGB, kind: ShineStyle["spark"]): HTMLCanvasElement {
  const S = 64, c = makeCanvas(S, S), x = c.getContext("2d")!;
  const [r, g, b] = color.map((v) => Math.round(v)) as RGB;
  const mid = S / 2;
  const core = x.createRadialGradient(mid, mid, 0, mid, mid, mid);
  if (kind === "mote") {
    core.addColorStop(0, `rgba(255,255,255,0.95)`);
    core.addColorStop(0.18, `rgba(${r},${g},${b},0.85)`);
    core.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = core; x.fillRect(0, 0, S, S);
    return c;
  }
  core.addColorStop(0, "rgba(255,255,255,1)");
  core.addColorStop(0.12, `rgba(${r},${g},${b},0.95)`);
  core.addColorStop(0.42, `rgba(${r},${g},${b},0.22)`);
  core.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = core; x.fillRect(0, 0, S, S);
  if (kind === "flare") return c;
  const rays = kind === "star6" ? 3 : 2;
  x.translate(mid, mid);
  for (let i = 0; i < rays; i++) {
    x.save();
    x.rotate((Math.PI / rays) * i + (kind === "star4" ? 0 : Math.PI / 6));
    const lg = x.createLinearGradient(-mid, 0, mid, 0);
    lg.addColorStop(0, `rgba(${r},${g},${b},0)`);
    lg.addColorStop(0.5, "rgba(255,255,255,0.95)");
    lg.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = lg;
    x.fillRect(-mid, -1.1, S, 2.2);
    x.restore();
  }
  return c;
}

/* ───────────────────────── التحليل الذكي ───────────────────────── */

const ANALYSIS_MAX = 320;

function analyzePixels(img: HTMLImageElement, src: string): ShineProfile {
  const k = Math.min(1, ANALYSIS_MAX / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(8, Math.round((img.naturalWidth || img.width) * k));
  const h = Math.max(8, Math.round((img.naturalHeight || img.height) * k));
  const src2d = makeCanvas(w, h);
  const sx = src2d.getContext("2d", { willReadFrequently: true })!;
  sx.drawImage(img, 0, 0, w, h);
  const data = sx.getImageData(0, 0, w, h).data; // يرمي خطأ إذا كانت الصورة بدون CORS

  const N = w * h;
  const lum = new Float32Array(N);
  const alpha = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    alpha[i] = data[o + 3]!;
    lum[i] = (0.2126 * data[o]! + 0.7152 * data[o + 1]! + 0.0722 * data[o + 2]!) / 255;
  }

  const mat = new Int8Array(N).fill(-1);
  const weight = new Float32Array(N);
  const counts: Record<Material, number> = Object.fromEntries(MATERIALS.map((m) => [m, 0])) as Record<Material, number>;
  let opaque = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (alpha[i]! < 140) continue;
      opaque++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      const o = i * 4, r = data[o]!, g = data[o + 1]!, b = data[o + 2]!;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const v = max / 255, chroma = (max - min) / 255, hue = hueOf(r, g, b, max, min);
      // تباين محلي: الحواف والزخارف المعدنية لها تباين عالٍ، الأشرعة الناعمة تباينها منخفض
      const L = lum[i]!;
      const contrast = (Math.abs(L - lum[i - 1]!) + Math.abs(L - lum[i + 1]!) + Math.abs(L - lum[i - w]!) + Math.abs(L - lum[i + w]!)) / 4;
      const cBoost = smooth(0.015, 0.09, contrast);

      let m: Material | null = null, wt = 0;
      if (v > 0.9 && chroma > 0.35) { m = "glow"; wt = 1; }
      else if (chroma > 0.3 && hue >= 36 && hue <= 62 && v > 0.55) { m = "gold"; wt = 0.55 + 0.45 * smooth(0.55, 0.95, v); }
      else if (chroma > 0.38 && hue >= 16 && hue < 36 && v > 0.55) { m = "bronze"; wt = (0.35 + 0.65 * cBoost) * smooth(0.55, 0.9, v); }
      else if (chroma > 0.25 && hue >= 175 && hue < 252 && v > 0.45) { m = "crystal"; wt = 0.5 + 0.5 * smooth(0.45, 0.95, v); }
      else if (chroma > 0.22 && hue >= 252 && hue < 325 && v > 0.42) { m = "amethyst"; wt = 0.5 + 0.5 * smooth(0.42, 0.95, v); }
      else if (chroma > 0.28 && hue >= 95 && hue < 175 && v > 0.38) { m = "emerald"; wt = 0.45 + 0.55 * smooth(0.38, 0.9, v); }
      else if (chroma > 0.42 && (hue < 14 || hue >= 335) && v > 0.42) { m = "ruby"; wt = 0.45 + 0.55 * smooth(0.42, 0.9, v); }
      else if (chroma < 0.12 && v > 0.68) { m = "silver"; wt = cBoost * smooth(0.68, 0.98, v); }
      else if (chroma > 0.12 && hue >= 245 && hue < 330 && v < 0.38 && v > 0.08) { m = "void"; wt = 0.35 + 0.4 * cBoost; }
      else if (v > 0.45 && hue >= 10 && hue < 50 && chroma > 0.15) { m = "varnish"; wt = 0.25 * smooth(0.45, 0.85, v) * (0.4 + 0.6 * cBoost); }

      if (m && wt > 0.02) {
        mat[i] = MATERIALS.indexOf(m);
        weight[i] = wt;
        counts[m] += wt;
      }
    }
  }

  const total = Math.max(1, opaque);
  const mix = Object.fromEntries(MATERIALS.map((m) => [m, counts[m] / total])) as Record<Material, number>;
  // الخامة الغالبة (الورنيش لا يغلب إلا إذا لم توجد خامات لامعة حقيقية)
  const ranked = MATERIALS.filter((m) => m !== "varnish").sort((a, b) => mix[b] - mix[a]);
  const top = ranked[0]!;
  const dominant: Material = mix[top] > 0.012 ? top : "varnish";
  const second = ranked[1]!;
  const secondary: Material | null = dominant !== "varnish" && mix[second] > 0.008 ? second : null;
  const style = { ...BASE_STYLE[dominant] };
  if (secondary && (secondary === "crystal" || secondary === "amethyst")) { style.prismatic = true; style.spark = "star6"; }
  if (secondary === "void" || dominant === "void") style.rimColor = [150, 60, 255];

  // خريطة اللمعة الملوّنة
  const mask = makeCanvas(w, h);
  const mx = mask.getContext("2d")!;
  const md = mx.createImageData(w, h);
  const dd = md.data;
  const whitenOf: Record<Material, number> = { gold: 0.28, bronze: 0.22, silver: 0.7, crystal: 0.42, amethyst: 0.36, emerald: 0.3, ruby: 0.3, glow: 0.5, void: 0.12, varnish: 0.35 };
  for (let i = 0; i < N; i++) {
    const mi = mat[i]!;
    if (mi < 0) continue;
    const o = i * 4;
    const m = MATERIALS[mi]!;
    let c: RGB;
    if (m === "void") c = [150, 70, 255];
    else c = glintColor(data[o]!, data[o + 1]!, data[o + 2]!, whitenOf[m]);
    dd[o] = c[0]; dd[o + 1] = c[1]; dd[o + 2] = c[2];
    dd[o + 3] = Math.round(255 * clamp01(weight[i]!) * (alpha[i]! / 255));
  }
  mx.putImageData(md, 0, 0);

  // نسخة ناعمة (توهج) بتصغير ثم تكبير — أسرع من blur وتعمل على كل المتصفحات
  const soft = makeCanvas(w, h);
  {
    const tiny = makeCanvas(Math.max(2, w / 6), Math.max(2, h / 6));
    const tx = tiny.getContext("2d")!;
    tx.imageSmoothingEnabled = true;
    tx.drawImage(mask, 0, 0, tiny.width, tiny.height);
    const s2 = soft.getContext("2d")!;
    s2.imageSmoothingEnabled = true;
    s2.drawImage(tiny, 0, 0, w, h);
  }

  // هالة الحواف للخامات السحرية
  let rim: HTMLCanvasElement | null = null;
  if (style.rimAlpha > 0) {
    rim = makeCanvas(w, h);
    const rx = rim.getContext("2d")!;
    const rd = rx.createImageData(w, h);
    const [rr, rg, rb] = style.rimColor;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (alpha[i]! < 120) continue;
        const edge = alpha[i - 1]! < 60 || alpha[i + 1]! < 60 || alpha[i - w]! < 60 || alpha[i + w]! < 60;
        if (!edge) continue;
        const o = i * 4;
        rd.data[o] = rr; rd.data[o + 1] = rg; rd.data[o + 2] = rb; rd.data[o + 3] = 255;
      }
    }
    rx.putImageData(rd, 0, 0);
    // تنعيم الهالة
    const tiny = makeCanvas(Math.max(2, w / 4), Math.max(2, h / 4));
    tiny.getContext("2d")!.drawImage(rim, 0, 0, tiny.width, tiny.height);
    rx.clearRect(0, 0, w, h);
    rx.drawImage(tiny, 0, 0, w, h);
    rx.globalCompositeOperation = "lighter";
    rx.drawImage(tiny, 0, 0, w, h);
  }

  // نقاط البريق: أعلى نقطة لمعانًا في كل خلية من شبكة فوق السفينة
  const cand: { i: number; s: number }[] = [];
  const cell = Math.max(6, Math.round(Math.min(w, h) / 14));
  for (let cy = y0; cy <= y1; cy += cell) {
    for (let cx = x0; cx <= x1; cx += cell) {
      let best = -1, bs = 0;
      for (let y = cy; y < Math.min(cy + cell, y1 + 1); y++) {
        for (let x = cx; x < Math.min(cx + cell, x1 + 1); x++) {
          const i = y * w + x;
          if (mat[i]! < 0) continue;
          const m = MATERIALS[mat[i]!]!;
          const bonus = m === "glow" ? 1.6 : m === "varnish" ? 0.4 : m === "void" ? 0.7 : 1;
          const s = weight[i]! * (0.4 + lum[i]!) * bonus;
          if (s > bs) { bs = s; best = i; }
        }
      }
      if (best >= 0 && bs > 0.25) cand.push({ i: best, s: bs });
    }
  }
  cand.sort((a, b) => b.s - a.s);
  const sparks: Spark[] = [];
  const minD = cell * 1.4;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const c of cand) {
    if (sparks.length >= 40) break;
    const x = c.i % w, y = Math.floor(c.i / w);
    if (sparks.some((s) => Math.hypot(s.x * w - x, s.y * h - y) < minD)) continue;
    const o = c.i * 4;
    const m = MATERIALS[mat[c.i]!]!;
    const color: RGB = m === "void" ? [175, 110, 255] : glintColor(data[o]!, data[o + 1]!, data[o + 2]!, m === "silver" ? 0.75 : 0.35);
    const kind: ShineStyle["spark"] = m === "glow" ? "flare" : m === "void" ? "mote" : style.spark;
    sparks.push({
      x: x / w, y: y / h,
      size: (m === "glow" ? 1.15 : 0.8 + rnd() * 0.5),
      period: 1.7 + rnd() * 2.4,
      phase: rnd() * Math.PI * 2,
      sprite: sparkSprite(color, kind),
    });
  }

  // ── مسارات الضوء المتدفق: خيوط تمشي داخل البكسلات اللامعة فقط ولا تخرج منها ──
  const walk = new Uint8Array(N);
  const walkList: number[] = [];
  const allowVarnish = dominant === "varnish";
  const varnishIdx = MATERIALS.indexOf("varnish");
  for (let i = 0; i < N; i++) {
    const mi = mat[i]!;
    if (mi < 0 || weight[i]! < 0.16) continue;
    if (mi === varnishIdx && !allowVarnish) continue;
    walk[i] = 1; walkList.push(i);
  }
  const flow = makeCanvas(w, h);
  {
    const fx = flow.getContext("2d")!;
    const fd = fx.createImageData(w, h);
    for (const i of walkList) { const o = i * 4; fd.data[o] = fd.data[o + 1] = fd.data[o + 2] = 255; fd.data[o + 3] = 255; }
    fx.putImageData(fd, 0, 0);
  }
  const isW = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && walk[(y | 0) * w + (x | 0)] === 1;
  const U = w / 900; // المقاييس الأصلية مصممة على عرض 900px
  const streams: Stream[] = [];
  const minGap = Math.max(5, 40 * U);
  const maxStreams = walkList.length > 120 ? 28 : 0;
  for (let tries = 0; streams.length < maxStreams && tries < 4000; tries++) {
    const i = walkList[(rnd() * walkList.length) | 0]!;
    const px = i % w, py = (i / w) | 0;
    if (streams.some((st2) => Math.hypot(st2.pts[0]! - px, st2.pts[1]! - py) < minGap)) continue;
    const L = (260 + rnd() * 340) * U, step = Math.max(0.8, 2.5 * U);
    const pts: number[] = [px, py];
    let cx2 = px, cy2 = py, a = rnd() * Math.PI * 2, len = 0, stuck = 0;
    while (len < L && stuck < 150) {
      a += (rnd() - 0.5) * 0.25;
      const nx = cx2 + Math.cos(a) * step, ny = cy2 + Math.sin(a) * step;
      if (isW(nx, ny)) { cx2 = nx; cy2 = ny; pts.push(cx2, cy2); len += step; stuck = 0; }
      else { a += 1 + rnd() * 2.2; stuck++; }
    }
    if (pts.length / 2 < Math.max(12, 45 * U * 2.5)) continue;
    const o = i * 4;
    const m = MATERIALS[mat[i]!]!;
    const color: RGB = m === "void" ? [170, 90, 255] : glintColor(data[o]!, data[o + 1]!, data[o + 2]!, m === "silver" ? 0.55 : 0.12);
    streams.push({
      pts: new Float32Array(pts), n: pts.length / 2,
      r: Math.max(3, (22 + rnd() * 24) * U * 1.15),
      spd: 0.5 + rnd() * 1.1, ph: rnd() * Math.PI * 2,
      f: 1.2 + rnd() * 3.5, f2: 5 + rnd() * 9, fp: rnd() * Math.PI * 2, color,
    });
  }

  const bbox: [number, number, number, number] = x1 > x0 ? [x0 / w, y0 / h, (x1 - x0 + 1) / w, (y1 - y0 + 1) / h] : [0, 0, 1, 1];
  return {
    src, w, h, mask, soft, flow: streams.length ? flow : null, streams, rim, sparks, mix, dominant, secondary, bbox, style, tainted: false,
    work: makeCanvas(w, h), workSoft: makeCanvas(Math.max(2, w / 2), Math.max(2, h / 2)),
  };
}

/** احتياطي إذا منع المتصفح قراءة البكسلات: لمعة ورنيش هادئة على شكل السفينة فقط. */
function silhouetteProfile(img: HTMLImageElement, src: string): ShineProfile {
  const k = Math.min(1, ANALYSIS_MAX / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(8, Math.round((img.naturalWidth || img.width) * k));
  const h = Math.max(8, Math.round((img.naturalHeight || img.height) * k));
  const mask = makeCanvas(w, h);
  const mx = mask.getContext("2d")!;
  mx.drawImage(img, 0, 0, w, h);
  mx.globalCompositeOperation = "source-in";
  mx.fillStyle = "rgba(255,236,200,0.55)";
  mx.fillRect(0, 0, w, h);
  const soft = makeCanvas(w, h);
  soft.getContext("2d")!.drawImage(mask, 0, 0);
  const mix = Object.fromEntries(MATERIALS.map((m) => [m, 0])) as Record<Material, number>;
  mix.varnish = 1;
  return {
    src, w, h, mask, soft, flow: null, streams: [], rim: null, sparks: [], mix, dominant: "varnish", secondary: null, bbox: [0, 0, 1, 1],
    style: { ...BASE_STYLE.varnish }, tainted: true,
    work: makeCanvas(w, h), workSoft: makeCanvas(Math.max(2, w / 2), Math.max(2, h / 2)),
  };
}

const cache = new Map<string, Promise<ShineProfile | null>>();
const ready = new Map<string, ShineProfile>();
const failed = new Set<string>();

/** يحلل صورة السفينة مرة واحدة ويعيد ملف لمعتها (مخزّن في الذاكرة). */
export function analyzeShip(src: string | null | undefined): Promise<ShineProfile | null> {
  if (!isBrowser || !src || failed.has(src)) return Promise.resolve(null);
  const hit = cache.get(src);
  if (hit) return hit;
  const job = (async () => {
    let img: HTMLImageElement;
    try { img = await loadImage(src, true); }
    catch {
      try { img = await loadImage(src, false); } catch { return null; }
    }
    try { return analyzePixels(img, src); }
    catch { return silhouetteProfile(img, src); }
  })();
  cache.set(src, job);
  void job.then((p) => { if (p) ready.set(src, p); else { cache.delete(src); failed.add(src); } });
  return job;
}

/** يرجع الملف فورًا إن كان محللاً من قبل، ويبدأ التحليل في الخلفية إن لم يكن. */
export function profileNow(src: string | null | undefined): ShineProfile | null {
  if (!src) return null;
  const p = ready.get(src);
  if (p) return p;
  if (!cache.has(src)) void analyzeShip(src);
  return null;
}

/* ───────────────────────── الرسم ───────────────────────── */

export type ShineDraw = {
  /** شدة اللمعة: 1 = لمعة البحّار، 1.35 = القبطان، 1.75 = الأسطورة */
  intensity: number;
  /** شفافية عامة (للظهور والاختفاء التدريجي) */
  alpha?: number;
  /** رسم الجزء المحدد من الصورة فقط (مثل محرك البحر الذي يقص حدود السفينة) */
  region?: [number, number, number, number];
  flip?: boolean;
  /** إخفاء اللمعة أسفل هذا الارتفاع (0..1 من المنطقة) — خط الماء */
  clipBottom?: number;
};

/**
 * يرسم خيوط الضوء المتدفق على لوحة العمل بحجم التحليل:
 * كل خيط رأس مضيء بذيل يسير ذهابًا وإيابًا على مساره داخل الخامة، ثم يُقص بقناع الخامة
 * فلا يخرج الضوء أبدًا خارج الذهب/الكريستال/الفضة الموجودة في صورة السفينة.
 */
function paintFlow(p: ShineProfile, t: number, I: number) {
  const W = p.work, wx = W.getContext("2d")!;
  wx.globalCompositeOperation = "source-over";
  wx.clearRect(0, 0, W.width, W.height);
  const T = t * 0.9;
  const strength = Math.min(1.6, 0.75 + 0.45 * I);
  const TRAIL = 8;
  for (const o of p.streams) {
    const n = o.n;
    const I0 = Math.pow(0.5 + 0.5 * Math.sin(T * o.f * 2 + o.ph), 1.4) * (0.55 + 0.45 * Math.sin(T * o.f2 + o.fp)) * (0.7 + 0.3 * Math.sin(T * 0.9 + o.fp * 2));
    const In = Math.min(2.4, (0.14 + 1.15 * I0) * strength * 1.6);
    if (In < 0.04) continue;
    const [r, g, b] = o.color;
    const cr = Math.round(r + (255 - r) * 0.65), cg = Math.round(g + (255 - g) * 0.65), cb = Math.round(b + (255 - b) * 0.55);
    const dr = Math.round(r * 0.95), dg = Math.round(g * 0.62), db = Math.round(b * 0.2);
    for (let k = 0; k < TRAIL; k++) {
      const wgt = (k + 1) / TRAIL;
      const u = 0.5 - 0.5 * Math.cos((T * o.spd - (TRAIL - k - 1) * 0.04) * 1.6 + o.ph);
      const idx = Math.min(n - 1, Math.max(0, Math.round(u * (n - 1))));
      const x = o.pts[idx * 2]!, y = o.pts[idx * 2 + 1]!;
      const rad = o.r * (0.55 + 0.45 * wgt);
      const gr = wx.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(${cr},${cg},${cb},${Math.min(1, In * wgt)})`);
      gr.addColorStop(0.24, `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.min(1, In * wgt * 0.95)})`);
      gr.addColorStop(0.58, `rgba(${dr},${dg},${db},${Math.min(1, In * wgt * 0.5)})`);
      gr.addColorStop(1, `rgba(${dr},${dg},${db},0)`);
      wx.fillStyle = gr;
      wx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  wx.globalCompositeOperation = "destination-in";
  wx.drawImage(p.flow!, 0, 0);
  // التوهج الناعم: نسخة مصغّرة من الضوء (أسرع من blur)، ويبقى داخل حدود السفينة لأنه مقصوص بالـ mask
  const WS = p.workSoft, wsx = WS.getContext("2d")!;
  wsx.globalCompositeOperation = "source-over";
  wsx.clearRect(0, 0, WS.width, WS.height);
  wsx.drawImage(W, 0, 0, WS.width, WS.height);
  wsx.globalCompositeOperation = "lighter";
  wsx.drawImage(W, 0, 0, WS.width, WS.height);
  wsx.globalCompositeOperation = "destination-in";
  wsx.drawImage(p.soft, 0, 0, WS.width, WS.height);
}

/**
 * يرسم اللمعة داخل المستطيل (dx,dy,dw,dh) بالتحويل الحالي للـ ctx.
 * المستطيل يمثل الصورة كاملة، أو region إن حُددت.
 */
export function drawShine(ctx: CanvasRenderingContext2D, p: ShineProfile, dx: number, dy: number, dw: number, dh: number, t: number, opt: ShineDraw) {
  const I = Math.max(0, opt.intensity) * (opt.alpha ?? 1);
  if (I <= 0.001 || dw < 4 || dh < 4) return;
  const st = p.style;
  const [rx, ry, rw, rh] = opt.region ?? [0, 0, 1, 1];
  const sx = rx * p.w, sy = ry * p.h, sw = Math.max(1, rw * p.w), sh = Math.max(1, rh * p.h);

  const flowing = p.streams.length > 0 && !!p.flow;
  const W = p.work, wx = W.getContext("2d")!;
  const WS = p.workSoft, wsx = WS.getContext("2d")!;
  if (flowing) paintFlow(p, t, I);
  else {
  // 1) (احتياطي للسفن بلا خامات لامعة) شعاع الضوء يمر قطريًا على الخامات فقط، بلونها
  const cyc = (t / st.sweepEvery) % 1;
  const travel = -0.35 + cyc * 1.9; // يدخل من خارج السفينة ويخرج منها ثم يرتاح قليلاً
  wx.globalCompositeOperation = "source-over";
  wx.clearRect(0, 0, W.width, W.height);
  wx.drawImage(p.mask, 0, 0);
  wx.globalCompositeOperation = "destination-in";
  const bx0 = p.bbox[0] * p.w, bw0 = p.bbox[2] * p.w;
  const cx = bx0 + travel * bw0;
  const half = st.sweepWidth * bw0 * (0.85 + 0.15 * I);
  const g = wx.createLinearGradient(cx - half, 0, cx + half, p.h * 0.35);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.5, `rgba(0,0,0,${clamp01(st.sweepAlpha)})`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  wx.fillStyle = g;
  wx.fillRect(0, 0, W.width, W.height);

  wsx.globalCompositeOperation = "source-over";
  wsx.clearRect(0, 0, WS.width, WS.height);
  wsx.drawImage(p.soft, 0, 0, WS.width, WS.height);
  wsx.globalCompositeOperation = "destination-in";
  wsx.drawImage(W, 0, 0, WS.width, WS.height);
  }

  ctx.save();
  if (opt.clipBottom !== undefined && opt.clipBottom < 1) {
    ctx.beginPath();
    ctx.rect(dx - dw, dy - dh, dw * 3, dh + dh * opt.clipBottom);
    ctx.clip();
  }
  if (opt.flip) { ctx.translate(dx + dw, dy); ctx.scale(-1, 1); dx = 0; dy = 0; }
  ctx.globalCompositeOperation = "lighter";

  // 2) هالة الحواف (كريستال/جمشت/ظلام)
  if (p.rim && st.rimAlpha > 0) {
    const pulse = 0.65 + 0.35 * Math.sin(t * (p.dominant === "void" ? 1.6 : 1.1));
    ctx.globalAlpha = clamp01(st.rimAlpha * pulse * Math.min(1.4, I));
    ctx.drawImage(p.rim, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  // 3) توهج الخامات الهادئ (أخف مع الضوء المتدفق حتى لا يبدو وميضًا)
  if (st.baseAlpha > 0 && !flowing) {
    const pulse = 1 + st.basePulse * Math.sin(t * 2.1) / Math.max(0.01, st.baseAlpha);
    ctx.globalAlpha = clamp01(st.baseAlpha * Math.max(0.2, pulse) * Math.min(1.5, I));
    ctx.drawImage(p.mask, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  // 4) الضوء: حاد (مرتين بالإضافة = لون الذهب المنصهر) + توهج ناعم حوله
  if (flowing) {
    ctx.globalAlpha = 1;
    ctx.drawImage(W, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.drawImage(W, sx, sy, sw, sh, dx, dy, dw, dh);
    if (I > 1.2) ctx.drawImage(W, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.globalAlpha = clamp01(0.9 * Math.min(1.6, I));
    ctx.drawImage(WS, sx / 2, sy / 2, sw / 2, sh / 2, dx, dy, dw, dh);
  } else {
    ctx.globalAlpha = clamp01(0.95 * Math.min(1.6, I));
    ctx.drawImage(W, sx, sy, sw, sh, dx, dy, dw, dh);
    if (I > 1.2) ctx.drawImage(W, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.globalAlpha = clamp01(0.8 * Math.min(1.6, I));
    ctx.drawImage(WS, sx / 2, sy / 2, sw / 2, sh / 2, dx, dy, dw, dh);
  }

  // 5) البريق
  const count = Math.min(p.sparks.length, Math.round(st.sparkCount * (0.65 + 0.35 * I) * (flowing ? 0.5 : 1)));
  const unit = dw / rw / 26 * st.sparkScale * (0.85 + 0.2 * I);
  for (let k = 0; k < count; k++) {
    const s = p.sparks[k]!;
    if (s.x < rx || s.x > rx + rw || s.y < ry || s.y > ry + rh) continue;
    let a = Math.sin((t / s.period) * Math.PI * 2 + s.phase);
    a = a > 0 ? Math.pow(a, st.spark === "flare" ? 2 : 6) : 0;
    let px = dx + ((s.x - rx) / rw) * dw;
    let py = dy + ((s.y - ry) / rh) * dh;
    if (st.spark === "mote") {
      const life = ((t / s.period + s.phase) % 1 + 1) % 1;
      py -= life * unit * 3.5;
      a = Math.sin(life * Math.PI);
    }
    if (a < 0.02) continue;
    const size = unit * s.size * (0.6 + 0.6 * a) * (st.spark === "mote" ? 0.55 : 1);
    ctx.globalAlpha = clamp01(a * Math.min(1.3, I));
    if (st.prismatic) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 0.6 + s.phase);
      ctx.drawImage(s.sprite, -size, -size, size * 2, size * 2);
      ctx.restore();
    } else {
      ctx.drawImage(s.sprite, px - size, py - size, size * 2, size * 2);
    }
  }
  ctx.restore();
}

/* ───────────────────────── الحلقة المشتركة ───────────────────────── */

type Tick = (t: number) => void;
const ticks = new Set<Tick>();
let rafId = 0, lastFrame = 0;
const FRAME_MS = 1000 / 30;

function loop(now: number) {
  rafId = ticks.size ? requestAnimationFrame(loop) : 0;
  if (document.hidden) return;
  if (now - lastFrame < FRAME_MS) return;
  lastFrame = now;
  const t = now / 1000;
  ticks.forEach((fn) => { try { fn(t); } catch { /* رسم فاشل لا يوقف اللعبة */ } });
}

/** يشترك في حلقة الرسم الموحدة؛ يرجع دالة الإلغاء. */
export function onShineFrame(fn: Tick): () => void {
  if (!isBrowser) return () => undefined;
  ticks.add(fn);
  if (!rafId) rafId = requestAnimationFrame(loop);
  return () => { ticks.delete(fn); };
}

export function prefersReducedShine() {
  if (!isBrowser) return false;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-game-motion") || document.body.classList.contains("reduce-game-motion");
}

/* ───────────────────────── منتجات اللمعة ───────────────────────── */

/** شدة اللمعة حسب قوة المنتج (نسبة الصحة الإضافية). */
export function shineIntensity(power: number | null | undefined) {
  if (!power || power <= 0) return 0;
  if (power >= 15) return 1.75;
  if (power >= 10) return 1.35;
  return 1;
}

/** وصف قصير لما وجده المحرك في السفينة (للاستوديو). */
export function describeProfile(p: ShineProfile) {
  const parts = MATERIALS.filter((m) => p.mix[m] > 0.004 && m !== "varnish")
    .sort((a, b) => p.mix[b] - p.mix[a])
    .slice(0, 4)
    .map((m) => `${MATERIAL_LABEL[m]} ${(p.mix[m] * 100).toFixed(1)}%`);
  return parts.length ? parts.join(" · ") : MATERIAL_LABEL.varnish;
}
