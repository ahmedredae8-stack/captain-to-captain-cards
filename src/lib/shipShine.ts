/**
 * shipShine.ts — لمعة السفن حسب المستوى.
 *
 * كل مستوى له تأثير خاص مصمم على شكل سفنه (لا يُؤخذ اللون من بكسلات الصورة):
 *   1 خشب البلوط   → ورنيش دافئ ولمعات نحاس هادئة
 *   2 زمرد البحار  → بريق زمردي وهالة خضراء ناعمة
 *   3 رخام وذهب    → ذهب منصهر يسيل داخل الزخارف (نفس معاينة «لمعة السفينة الدهبي»)
 *   4 ياقوت أزرق   → كريستال جليدي ونجوم منشورية وندف ثلج
 *   5 لؤلؤ ملكي    → لمعة لؤلؤية بألوان قوس قزح وفقاعات
 *   6 جمشت بنفسجي  → كريستال بنفسجي نابض وشظايا تصعد
 *   7 عاج وأبنوس   → ضوء القمر الفضي على العاج
 *   8 ذهب أسود     → ذهب منصهر قوي وجمر يتطاير
 *   9 ظلال الأعماق → هالة ظلام بنفسجية وأرواح تصعد
 *  10 نور السماء   → نور سماوي، أشعة وهالة وأضواء طائرة
 *
 * التحليل يحدد «أين» تلمع السفينة فقط (الزخارف والمعادن والأحجار، بدون الأشرعة)،
 * والمستوى يحدد «كيف» و«بأي لون». التحليل مرة واحدة لكل صورة، والرسم بحلقة واحدة (30 إطار/ث).
 */

export type Material =
  | "oak" | "emerald" | "gold" | "sapphire" | "pearl" | "amethyst" | "ivory" | "blackgold" | "void" | "celestial";

export const MATERIAL_LABEL: Record<Material, string> = {
  oak: "ورنيش البلوط",
  emerald: "بريق الزمرد",
  gold: "الذهب المنصهر",
  sapphire: "كريستال الياقوت الأزرق",
  pearl: "لمعة اللؤلؤ الملكي",
  amethyst: "كريستال الجمشت البنفسجي",
  ivory: "ضوء القمر على العاج",
  blackgold: "الذهب الأسود والجمر",
  void: "طاقة ظلال الأعماق",
  celestial: "نور السماء",
};

const TIER_MATERIAL: Record<number, Material> = {
  1: "oak", 2: "emerald", 3: "gold", 4: "sapphire", 5: "pearl",
  6: "amethyst", 7: "ivory", 8: "blackgold", 9: "void", 10: "celestial",
};

type RGB = [number, number, number];
type SparkKind = "star4" | "star6" | "flare";
type Particle = "none" | "snow" | "bubble" | "shard" | "ember" | "soul" | "light";

type TierStyle = {
  /** ألوان شريط اللمعان الذي يمر على الزخارف (من الطرف للمنتصف للطرف) */
  sheen: RGB[];
  sheenEvery: number;   // ثواني بين كل مرور
  sheenWidth: number;   // عرض الشريط نسبة لعرض السفينة
  sheenAlpha: number;
  /** ألوان متغيرة مع الوقت (لؤلؤ) */
  iridescent?: boolean;
  /** خيوط ذهب منصهر تسيل داخل الزخارف */
  flow?: { color: RGB; hot: RGB; count: number; alpha: number };
  /** هالة حول حدود السفينة */
  rim?: { color: RGB; alpha: number; pulse: number };
  /** نبض الأحجار الكريمة */
  gem?: { color: RGB; alpha: number; speed: number };
  sparks: { kind: SparkKind; colors: RGB[]; count: number; scale: number; spin?: boolean };
  particle: { kind: Particle; color: RGB; count: number };
};

const STYLE: Record<Material, TierStyle> = {
  oak: {
    sheen: [[255, 196, 120], [255, 236, 190], [255, 196, 120]], sheenEvery: 5.5, sheenWidth: 0.2, sheenAlpha: 0.32,
    sparks: { kind: "flare", colors: [[255, 214, 150]], count: 6, scale: 0.75 },
    particle: { kind: "none", color: [0, 0, 0], count: 0 },
  },
  emerald: {
    sheen: [[40, 220, 140], [200, 255, 225], [40, 220, 140]], sheenEvery: 4.4, sheenWidth: 0.17, sheenAlpha: 0.55,
    rim: { color: [70, 240, 160], alpha: 0.22, pulse: 1.1 },
    gem: { color: [90, 255, 170], alpha: 0.45, speed: 1.6 },
    sparks: { kind: "star4", colors: [[120, 255, 190], [220, 255, 235]], count: 14, scale: 0.9 },
    particle: { kind: "none", color: [0, 0, 0], count: 0 },
  },
  gold: {
    sheen: [[255, 170, 40], [255, 245, 190], [255, 170, 40]], sheenEvery: 4.2, sheenWidth: 0.16, sheenAlpha: 0.7,
    flow: { color: [255, 205, 60], hot: [255, 250, 200], count: 26, alpha: 0.85 },
    gem: { color: [255, 210, 90], alpha: 0.3, speed: 2.2 },
    sparks: { kind: "star4", colors: [[255, 222, 120], [255, 250, 220]], count: 16, scale: 1 },
    particle: { kind: "none", color: [0, 0, 0], count: 0 },
  },
  sapphire: {
    sheen: [[60, 150, 255], [225, 245, 255], [60, 150, 255]], sheenEvery: 4.6, sheenWidth: 0.22, sheenAlpha: 0.6,
    rim: { color: [110, 200, 255], alpha: 0.32, pulse: 1.0 },
    gem: { color: [130, 210, 255], alpha: 0.55, speed: 1.4 },
    sparks: { kind: "star6", colors: [[150, 220, 255], [255, 255, 255], [190, 170, 255]], count: 22, scale: 1.05, spin: true },
    particle: { kind: "snow", color: [220, 240, 255], count: 14 },
  },
  pearl: {
    sheen: [[255, 190, 230], [190, 240, 255], [255, 240, 200], [215, 195, 255]], sheenEvery: 4.8, sheenWidth: 0.26, sheenAlpha: 0.55,
    iridescent: true,
    rim: { color: [255, 235, 245], alpha: 0.16, pulse: 0.8 },
    sparks: { kind: "star4", colors: [[255, 230, 245], [220, 245, 255], [255, 255, 255]], count: 18, scale: 0.95 },
    particle: { kind: "bubble", color: [235, 245, 255], count: 12 },
  },
  amethyst: {
    sheen: [[150, 70, 255], [240, 210, 255], [200, 80, 255]], sheenEvery: 4.6, sheenWidth: 0.2, sheenAlpha: 0.65,
    rim: { color: [180, 100, 255], alpha: 0.4, pulse: 1.4 },
    gem: { color: [200, 120, 255], alpha: 0.7, speed: 1.8 },
    sparks: { kind: "star6", colors: [[210, 150, 255], [255, 235, 255], [160, 120, 255]], count: 24, scale: 1.05, spin: true },
    particle: { kind: "shard", color: [205, 140, 255], count: 14 },
  },
  ivory: {
    sheen: [[200, 215, 240], [255, 255, 255], [200, 215, 240]], sheenEvery: 3.4, sheenWidth: 0.1, sheenAlpha: 0.7,
    rim: { color: [215, 225, 255], alpha: 0.12, pulse: 0.7 },
    gem: { color: [190, 130, 255], alpha: 0.5, speed: 2.4 },
    sparks: { kind: "star4", colors: [[235, 240, 255], [255, 255, 255]], count: 18, scale: 0.9 },
    particle: { kind: "none", color: [0, 0, 0], count: 0 },
  },
  blackgold: {
    sheen: [[255, 140, 20], [255, 235, 160], [255, 140, 20]], sheenEvery: 3.8, sheenWidth: 0.14, sheenAlpha: 0.55,
    flow: { color: [255, 180, 40], hot: [255, 245, 190], count: 32, alpha: 1 },
    gem: { color: [255, 120, 60], alpha: 0.45, speed: 2.6 },
    sparks: { kind: "star4", colors: [[255, 210, 110], [255, 245, 210]], count: 18, scale: 1.05 },
    particle: { kind: "ember", color: [255, 150, 40], count: 20 },
  },
  void: {
    sheen: [[90, 30, 200], [200, 150, 255], [90, 30, 200]], sheenEvery: 6, sheenWidth: 0.24, sheenAlpha: 0.45,
    rim: { color: [140, 60, 255], alpha: 0.6, pulse: 1.7 },
    gem: { color: [170, 90, 255], alpha: 0.75, speed: 1.2 },
    sparks: { kind: "flare", colors: [[180, 110, 255]], count: 12, scale: 1 },
    particle: { kind: "soul", color: [160, 90, 255], count: 16 },
  },
  celestial: {
    sheen: [[120, 230, 255], [255, 255, 255], [255, 225, 140]], sheenEvery: 4.2, sheenWidth: 0.26, sheenAlpha: 0.7,
    rim: { color: [190, 245, 255], alpha: 0.38, pulse: 1.0 },
    gem: { color: [140, 240, 255], alpha: 0.65, speed: 1.5 },
    sparks: { kind: "star6", colors: [[170, 240, 255], [255, 236, 160], [255, 255, 255]], count: 26, scale: 1.1, spin: true },
    particle: { kind: "light", color: [220, 250, 255], count: 18 },
  },
};

export type Spark = { x: number; y: number; size: number; period: number; phase: number; sprite: HTMLCanvasElement };
export type Stream = { pts: Float32Array; n: number; r: number; spd: number; ph: number; f: number; f2: number; fp: number };
type Mote = { x: number; y: number; size: number; speed: number; phase: number; drift: number };

export type ShineProfile = {
  src: string;
  tier: number;
  w: number;
  h: number;
  /** أين تلمع السفينة: الزخارف والمعادن والأحجار (أبيض بشفافية حسب القوة) */
  trim: HTMLCanvasElement;
  /** الأحجار المضيئة فقط */
  gems: HTMLCanvasElement | null;
  rim: HTMLCanvasElement | null;
  /** قناع الذهب لخيوط الضوء المتدفق */
  flow: HTMLCanvasElement | null;
  streams: Stream[];
  sparks: Spark[];
  motes: Mote[];
  bbox: [number, number, number, number];
  mix: Record<Material, number>;
  dominant: Material;
  secondary: Material | null;
  tainted: boolean;
  work: HTMLCanvasElement;
  workSoft: HTMLCanvasElement;
  tints: Map<string, HTMLCanvasElement>;
};

/* ───────────────────────── أدوات ───────────────────────── */

const isBrowser = typeof window !== "undefined" && typeof document !== "undefined";
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp01(a).toFixed(3)})`;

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

/** يستخرج رقم المستوى من مسار صورة السفينة (tier-6/ أو level_06_). */
export function tierFromSrc(src: string | null | undefined): number | null {
  if (!src) return null;
  const m = /tier-(\d{1,2})\//i.exec(src) ?? /level_(\d{1,2})_/i.exec(src);
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= 10 ? n : null;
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

/** رسمة بريق حادة (تُرسم مرة واحدة ثم تُعاد كل إطار). */
function sparkSprite(color: RGB, kind: SparkKind): HTMLCanvasElement {
  const S = 64, c = makeCanvas(S, S), x = c.getContext("2d")!;
  const mid = S / 2;
  const core = x.createRadialGradient(mid, mid, 0, mid, mid, mid * (kind === "flare" ? 1 : 0.55));
  core.addColorStop(0, "rgba(255,255,255,1)");
  core.addColorStop(0.2, rgba(color, 0.9));
  core.addColorStop(0.6, rgba(color, 0.18));
  core.addColorStop(1, rgba(color, 0));
  x.fillStyle = core; x.fillRect(0, 0, S, S);
  if (kind === "flare") return c;
  const rays = kind === "star6" ? 3 : 2;
  x.translate(mid, mid);
  for (let i = 0; i < rays; i++) {
    x.save();
    x.rotate((Math.PI / rays) * i + (kind === "star4" ? 0 : Math.PI / 6));
    const lg = x.createLinearGradient(-mid, 0, mid, 0);
    lg.addColorStop(0, rgba(color, 0));
    lg.addColorStop(0.5, "rgba(255,255,255,1)");
    lg.addColorStop(1, rgba(color, 0));
    x.fillStyle = lg;
    x.beginPath();
    x.moveTo(-mid, 0); x.lineTo(0, -1.6); x.lineTo(mid, 0); x.lineTo(0, 1.6); x.closePath();
    x.fill();
    x.restore();
  }
  return c;
}

/** نسخة ملوّنة من قناع (تُبنى مرة وتُخزن). */
function tinted(p: ShineProfile, key: string, mask: HTMLCanvasElement, color: RGB): HTMLCanvasElement {
  const k = `${key}:${color.join(",")}`;
  const hit = p.tints.get(k);
  if (hit) return hit;
  const c = makeCanvas(mask.width, mask.height), x = c.getContext("2d")!;
  x.drawImage(mask, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = rgba(color, 1);
  x.fillRect(0, 0, c.width, c.height);
  p.tints.set(k, c);
  return c;
}

/** تنعيم سريع بالتصغير ثم التكبير. */
function softCopy(src: HTMLCanvasElement, factor: number) {
  const w = src.width, h = src.height;
  const tiny = makeCanvas(Math.max(2, w / factor), Math.max(2, h / factor));
  const tx = tiny.getContext("2d")!;
  tx.imageSmoothingEnabled = true;
  tx.drawImage(src, 0, 0, tiny.width, tiny.height);
  const out = makeCanvas(w, h), ox = out.getContext("2d")!;
  ox.imageSmoothingEnabled = true;
  ox.drawImage(tiny, 0, 0, w, h);
  return out;
}

/* ───────────────────────── التحليل ───────────────────────── */

const ANALYSIS_MAX = 420;

/** للسفن المرفوعة بدون رقم مستوى: نختار المستوى الأقرب لألوانها. */
function guessTier(hist: { gold: number; green: number; blue: number; purple: number; white: number; dark: number; wood: number }) {
  const ranked = (Object.entries(hist) as [keyof typeof hist, number][]).sort((a, b) => b[1] - a[1]);
  const top = ranked[0]![0];
  return { gold: 3, green: 2, blue: 4, purple: 6, white: 5, dark: 9, wood: 1 }[top];
}

function analyzePixels(img: HTMLImageElement, src: string, tierHint: number | null): ShineProfile {
  const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
  const k = Math.min(1, ANALYSIS_MAX / Math.max(nw, nh));
  const w = Math.max(8, Math.round(nw * k)), h = Math.max(8, Math.round(nh * k));
  const c0 = makeCanvas(w, h);
  const x0c = c0.getContext("2d", { willReadFrequently: true })!;
  x0c.drawImage(img, 0, 0, w, h);
  const data = x0c.getImageData(0, 0, w, h).data; // يرمي خطأ إذا كانت الصورة بدون CORS

  const N = w * h;
  const lum = new Float32Array(N);
  const alpha = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    alpha[i] = data[o + 3]!;
    lum[i] = (0.2126 * data[o]! + 0.7152 * data[o + 1]! + 0.0722 * data[o + 2]!) / 255;
  }

  const trimW = new Float32Array(N);
  const gemW = new Float32Array(N);
  const goldW = new Float32Array(N);
  const hist = { gold: 0, green: 0, blue: 0, purple: 0, white: 0, dark: 0, wood: 0 };
  let bx0 = w, by0 = h, bx1 = 0, by1 = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (alpha[i]! < 150) continue;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      const o = i * 4, r = data[o]!, g = data[o + 1]!, b = data[o + 2]!;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const v = max / 255, ch = (max - min) / 255, hue = hueOf(r, g, b, max, min);
      const L = lum[i]!;
      const contrast = (Math.abs(L - lum[i - 1]!) + Math.abs(L - lum[i + 1]!) + Math.abs(L - lum[i - w]!) + Math.abs(L - lum[i + w]!)) / 4;
      const cB = smooth(0.02, 0.1, contrast);

      // الأشرعة: فاتحة وناعمة وقليلة التشبع → لا تلمع أبداً
      const sail = v > 0.72 && ch < 0.3 && contrast < 0.035;

      // ألوان الصورة (لتخمين مستوى السفن المرفوعة فقط)
      if (!sail) {
        if (v < 0.25) hist.dark += 1;
        else if (ch > 0.25 && hue >= 36 && hue <= 62 && v > 0.55) hist.gold += 1.4;
        else if (ch > 0.2 && hue > 95 && hue < 175) hist.green += 1.2;
        else if (ch > 0.2 && hue >= 175 && hue < 250) hist.blue += 1.2;
        else if (ch > 0.15 && hue >= 250 && hue < 330) hist.purple += 1.3;
        else if (ch < 0.12 && v > 0.7) hist.white += 0.8;
        else if (ch > 0.2 && hue >= 15 && hue < 40) hist.wood += 1;
      }
      if (sail) continue;

      let t = 0;
      // أحجار مضيئة: ساطعة ومشبعة
      if (v > 0.82 && ch > 0.42) { gemW[i] = smooth(0.82, 1, v); t = 1; }
      // معدن ملون (ذهب/نحاس/زخارف ملونة)
      if (ch > 0.22 && v > 0.5) t = Math.max(t, 0.45 + 0.55 * smooth(0.5, 0.95, v));
      // فضة/عاج/لؤلؤ: حواف وزخارف فاتحة فيها تفاصيل
      else if (ch < 0.22 && v > 0.6) t = Math.max(t, cB * smooth(0.6, 0.95, v));
      // خشب: لمعة ورنيش خفيفة على الأجزاء الدافئة
      else if (hue >= 12 && hue < 48 && ch > 0.15 && v > 0.3) t = Math.max(t, 0.22 * smooth(0.3, 0.75, v) * (0.5 + 0.5 * cB));
      trimW[i] = t;
      if (ch > 0.28 && hue >= 30 && hue <= 62 && v > 0.55) goldW[i] = 0.5 + 0.5 * smooth(0.55, 0.95, v);
    }
  }

  // المستوى 11 «أساطير البحار» خاماته مختلطة: نخمّن الخامة من ألوان كل سفينة بدل فرض الذهب
  const tier = tierHint && TIER_MATERIAL[tierHint] ? tierHint : guessTier(hist);
  const material = TIER_MATERIAL[tier] ?? "gold";
  const style = STYLE[material];

  const fromWeights = (wt: Float32Array, minW = 0.02) => {
    const c = makeCanvas(w, h), x = c.getContext("2d")!;
    const im = x.createImageData(w, h);
    let any = 0;
    for (let i = 0; i < N; i++) {
      const v = wt[i]!;
      if (v < minW) continue;
      const o = i * 4;
      im.data[o] = im.data[o + 1] = im.data[o + 2] = 255;
      im.data[o + 3] = Math.round(255 * clamp01(v) * (alpha[i]! / 255));
      any++;
    }
    x.putImageData(im, 0, 0);
    return { c, any };
  };

  const trim = fromWeights(trimW).c;
  const gemsM = fromWeights(gemW, 0.1);
  const gems = style.gem && gemsM.any > 12 ? gemsM.c : null;

  // هالة حدود السفينة
  let rim: HTMLCanvasElement | null = null;
  if (style.rim) {
    const rc = makeCanvas(w, h), rx = rc.getContext("2d")!;
    const rd = rx.createImageData(w, h);
    // الهالة على جسم السفينة الصلب فقط (لا على الحبال الرفيعة حتى لا تظهر نقاط متناثرة)
    const solid = new Uint8Array(N);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      let n = 0;
      for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) if (alpha[(y + oy) * w + x + ox]! > 120) n++;
      if (n >= 20) solid[y * w + x] = 1;
    }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!solid[i]) continue;
      if (solid[i - 1] && solid[i + 1] && solid[i - w] && solid[i + w]) continue;
      const o = i * 4;
      rd.data[o] = rd.data[o + 1] = rd.data[o + 2] = 255; rd.data[o + 3] = 255;
    }
    rx.putImageData(rd, 0, 0);
    const s1 = softCopy(rc, 3), s2 = softCopy(rc, 7);
    rx.clearRect(0, 0, w, h);
    rx.globalCompositeOperation = "lighter";
    rx.drawImage(s1, 0, 0); rx.drawImage(s2, 0, 0); rx.drawImage(s2, 0, 0);
    rim = rc;
  }

  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // البريق: أسطع نقطة زخرفة في كل خلية
  const cell = Math.max(6, Math.round(Math.min(w, h) / 14));
  const cand: { i: number; s: number }[] = [];
  for (let cy = by0; cy <= by1; cy += cell) for (let cx = bx0; cx <= bx1; cx += cell) {
    let best = -1, bs = 0;
    for (let y = cy; y < Math.min(cy + cell, by1 + 1); y++) for (let x = cx; x < Math.min(cx + cell, bx1 + 1); x++) {
      const i = y * w + x;
      const s = (trimW[i]! + gemW[i]! * 0.8) * (0.4 + lum[i]!);
      if (s > bs) { bs = s; best = i; }
    }
    if (best >= 0 && bs > 0.45) cand.push({ i: best, s: bs });
  }
  cand.sort((a, b) => b.s - a.s);
  const sprites = style.sparks.colors.map((c) => sparkSprite(c, style.sparks.kind));
  const sparks: Spark[] = [];
  for (const c of cand) {
    if (sparks.length >= 40) break;
    const x = c.i % w, y = (c.i / w) | 0;
    if (sparks.some((s) => Math.hypot(s.x * w - x, s.y * h - y) < cell * 1.4)) continue;
    sparks.push({ x: x / w, y: y / h, size: 0.75 + rnd() * 0.55, period: 1.8 + rnd() * 2.6, phase: rnd() * Math.PI * 2, sprite: sprites[sparks.length % sprites.length]! });
  }

  // خيوط الذهب المنصهر (المستويات الذهبية فقط) — نفس فكرة «لمعة السفينة الدهبي»
  let flow: HTMLCanvasElement | null = null;
  const streams: Stream[] = [];
  if (style.flow) {
    const walk = new Uint8Array(N), list: number[] = [];
    for (let i = 0; i < N; i++) if (goldW[i]! > 0.35) { walk[i] = 1; list.push(i); }
    if (list.length > 150) {
      flow = fromWeights(goldW, 0.35).c;
      const isW = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && walk[(y | 0) * w + (x | 0)] === 1;
      const U = w / 900, step = Math.max(0.8, 2.5 * U), gap = Math.max(5, 40 * U);
      for (let tries = 0; streams.length < style.flow.count && tries < 5000; tries++) {
        const i = list[(rnd() * list.length) | 0]!;
        const px = i % w, py = (i / w) | 0;
        if (streams.some((s) => Math.hypot(s.pts[0]! - px, s.pts[1]! - py) < gap)) continue;
        const L = (260 + rnd() * 340) * U;
        const pts: number[] = [px, py];
        let cx = px, cy = py, a = rnd() * Math.PI * 2, len = 0, stuck = 0;
        while (len < L && stuck < 150) {
          a += (rnd() - 0.5) * 0.25;
          const nx = cx + Math.cos(a) * step, ny = cy + Math.sin(a) * step;
          if (isW(nx, ny)) { cx = nx; cy = ny; pts.push(cx, cy); len += step; stuck = 0; }
          else { a += 1 + rnd() * 2.2; stuck++; }
        }
        if (pts.length / 2 < Math.max(10, 45 * U * 2)) continue;
        streams.push({
          pts: new Float32Array(pts), n: pts.length / 2,
          r: Math.max(2.5, (16 + rnd() * 16) * U * 1.1),
          spd: 0.5 + rnd() * 1.1, ph: rnd() * Math.PI * 2,
          f: 1.2 + rnd() * 3.5, f2: 5 + rnd() * 9, fp: rnd() * Math.PI * 2,
        });
      }
      if (!streams.length) flow = null;
    }
  }

  const motes: Mote[] = [];
  for (let i = 0; i < style.particle.count; i++) {
    motes.push({ x: rnd(), y: rnd(), size: 0.6 + rnd() * 0.8, speed: 0.6 + rnd() * 0.9, phase: rnd(), drift: (rnd() - 0.5) * 2 });
  }

  const mix = Object.fromEntries(Object.keys(MATERIAL_LABEL).map((m) => [m, m === material ? 1 : 0])) as Record<Material, number>;
  const bbox: [number, number, number, number] = bx1 > bx0 ? [bx0 / w, by0 / h, (bx1 - bx0 + 1) / w, (by1 - by0 + 1) / h] : [0, 0, 1, 1];
  return {
    src, tier, w, h, trim, gems, rim, flow, streams, sparks, motes, bbox, mix, dominant: material, secondary: null, tainted: false,
    work: makeCanvas(w, h), workSoft: makeCanvas(Math.max(2, w / 2), Math.max(2, h / 2)), tints: new Map(),
  };
}

/** احتياطي إذا منع المتصفح قراءة البكسلات: شريط لمعان هادئ على شكل السفينة بلون مستواها. */
function silhouetteProfile(img: HTMLImageElement, src: string, tierHint: number | null): ShineProfile {
  const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
  const k = Math.min(1, ANALYSIS_MAX / Math.max(nw, nh));
  const w = Math.max(8, Math.round(nw * k)), h = Math.max(8, Math.round(nh * k));
  const trim = makeCanvas(w, h), tx = trim.getContext("2d")!;
  tx.drawImage(img, 0, 0, w, h);
  tx.globalCompositeOperation = "source-in";
  tx.fillStyle = "rgba(255,255,255,0.4)";
  tx.fillRect(0, 0, w, h);
  const tier = tierHint && TIER_MATERIAL[tierHint] ? tierHint : 3;
  const material = TIER_MATERIAL[tier] ?? "gold";
  const mix = Object.fromEntries(Object.keys(MATERIAL_LABEL).map((m) => [m, m === material ? 1 : 0])) as Record<Material, number>;
  return {
    src, tier, w, h, trim, gems: null, rim: null, flow: null, streams: [], sparks: [], motes: [], bbox: [0, 0, 1, 1],
    mix, dominant: material, secondary: null, tainted: true,
    work: makeCanvas(w, h), workSoft: makeCanvas(Math.max(2, w / 2), Math.max(2, h / 2)), tints: new Map(),
  };
}

const cache = new Map<string, Promise<ShineProfile | null>>();
const ready = new Map<string, ShineProfile>();
const failed = new Set<string>();
const keyOf = (src: string, tier: number | null) => `${tier ?? "auto"}|${src}`;

/** يحلل صورة السفينة مرة واحدة. tier اختياري؛ إن لم يُعطَ يُقرأ من المسار أو يُخمَّن من الألوان. */
export function analyzeShip(src: string | null | undefined, tier?: number | null): Promise<ShineProfile | null> {
  if (!isBrowser || !src) return Promise.resolve(null);
  const t = tier ?? tierFromSrc(src);
  const key = keyOf(src, t);
  if (failed.has(key)) return Promise.resolve(null);
  const hit = cache.get(key);
  if (hit) return hit;
  const job = (async () => {
    let img: HTMLImageElement;
    try { img = await loadImage(src, true); }
    catch { try { img = await loadImage(src, false); } catch { return null; } }
    try { return analyzePixels(img, src, t); }
    catch { return silhouetteProfile(img, src, t); }
  })();
  cache.set(key, job);
  void job.then((p) => { if (p) ready.set(key, p); else { cache.delete(key); failed.add(key); } });
  return job;
}

/** يرجع الملف فوراً إن كان محللاً، ويبدأ التحليل في الخلفية إن لم يكن. */
export function profileNow(src: string | null | undefined, tier?: number | null): ShineProfile | null {
  if (!src) return null;
  const t = tier ?? tierFromSrc(src);
  const p = ready.get(keyOf(src, t));
  if (p) return p;
  if (!cache.has(keyOf(src, t))) void analyzeShip(src, t);
  return null;
}

/* ───────────────────────── الرسم ───────────────────────── */

export type ShineDraw = {
  /** شدة اللمعة: 1 = البحّار، 1.35 = القبطان، 1.75 = الأسطورة */
  intensity: number;
  alpha?: number;
  region?: [number, number, number, number];
  flip?: boolean;
  /** إخفاء اللمعة أسفل هذا الارتفاع (0..1) — خط الماء */
  clipBottom?: number;
};

/** خيوط الذهب المنصهر داخل قناع الذهب فقط. */
function paintFlow(p: ShineProfile, st: TierStyle, t: number, I: number) {
  const W = p.work, wx = W.getContext("2d")!;
  wx.globalCompositeOperation = "source-over";
  wx.clearRect(0, 0, W.width, W.height);
  const f = st.flow!;
  const T = t * 0.9, TRAIL = 9;
  const strength = Math.min(1.5, 0.7 + 0.45 * I) * f.alpha;
  for (const o of p.streams) {
    const I0 = Math.pow(0.5 + 0.5 * Math.sin(T * o.f * 2 + o.ph), 1.4) * (0.55 + 0.45 * Math.sin(T * o.f2 + o.fp)) * (0.7 + 0.3 * Math.sin(T * 0.9 + o.fp * 2));
    const In = Math.min(1.6, (0.12 + 1.1 * I0) * strength);
    if (In < 0.05) continue;
    for (let k = 0; k < TRAIL; k++) {
      const wg = (k + 1) / TRAIL;
      const u = 0.5 - 0.5 * Math.cos((T * o.spd - (TRAIL - k - 1) * 0.035) * 1.6 + o.ph);
      const idx = Math.min(o.n - 1, Math.max(0, Math.round(u * (o.n - 1))));
      const x = o.pts[idx * 2]!, y = o.pts[idx * 2 + 1]!;
      const rad = o.r * (0.5 + 0.5 * wg);
      const gr = wx.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, rgba(f.hot, In * wg));
      gr.addColorStop(0.3, rgba(f.color, In * wg * 0.85));
      gr.addColorStop(1, rgba(f.color, 0));
      wx.fillStyle = gr;
      wx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  wx.globalCompositeOperation = "destination-in";
  wx.drawImage(p.flow!, 0, 0);
  const WS = p.workSoft, wsx = WS.getContext("2d")!;
  wsx.globalCompositeOperation = "source-over";
  wsx.clearRect(0, 0, WS.width, WS.height);
  wsx.drawImage(W, 0, 0, WS.width, WS.height);
}

/** شريط اللمعان يمر قطرياً على الزخارف فقط بألوان المستوى. */
function paintSheen(p: ShineProfile, st: TierStyle, t: number, I: number) {
  const W = p.work, wx = W.getContext("2d")!;
  wx.globalCompositeOperation = "source-over";
  wx.clearRect(0, 0, W.width, W.height);
  const cyc = (t / st.sheenEvery) % 1;
  const travel = -0.3 + cyc * 1.9; // يمر ثم يرتاح
  const bx = p.bbox[0] * p.w, bw = p.bbox[2] * p.w;
  const cx = bx + travel * bw;
  const half = st.sheenWidth * bw * (0.9 + 0.1 * I);
  const g = wx.createLinearGradient(cx - half, 0, cx + half, p.h * 0.3);
  const cols = st.sheen;
  const shift = st.iridescent ? Math.floor(t * 0.8) % cols.length : 0;
  g.addColorStop(0, rgba(cols[shift % cols.length]!, 0));
  for (let i = 0; i < cols.length; i++) {
    const pos = 0.2 + (0.6 * i) / Math.max(1, cols.length - 1);
    const mid = 1 - Math.abs(pos - 0.5) * 1.4;
    g.addColorStop(pos, rgba(cols[(i + shift) % cols.length]!, st.sheenAlpha * mid));
  }
  g.addColorStop(1, rgba(cols[shift % cols.length]!, 0));
  wx.fillStyle = g;
  wx.fillRect(0, 0, W.width, W.height);
  wx.globalCompositeOperation = "destination-in";
  wx.drawImage(p.trim, 0, 0);
}

function drawParticles(ctx: CanvasRenderingContext2D, p: ShineProfile, st: TierStyle, t: number, I: number, dx: number, dy: number, dw: number, dh: number, region: [number, number, number, number]) {
  const kind = st.particle.kind;
  if (kind === "none" || !p.motes.length) return;
  const [rx, ry, rw, rh] = region;
  const [bx, by, bw, bh] = p.bbox;
  const unit = dw / rw / 60;
  const col = st.particle.color;
  for (const m of p.motes) {
    const life = ((t * 0.12 * m.speed + m.phase) % 1 + 1) % 1;
    let x = bx + m.x * bw, y = by + m.y * bh;
    let a = Math.sin(life * Math.PI);
    let size = unit * m.size;
    if (kind === "ember" || kind === "soul" || kind === "shard" || kind === "bubble") {
      y = by + bh * (0.85 - life * (kind === "bubble" ? 0.7 : 0.95));
      x += Math.sin(life * 6 + m.phase * 9) * 0.02 * m.drift;
    } else if (kind === "snow") {
      y = by + bh * (life * 0.9);
      x += Math.sin(life * 5 + m.phase * 7) * 0.025;
    } else if (kind === "light") {
      y = by + bh * (0.9 - life * 0.8);
      a *= 0.6 + 0.4 * Math.sin(t * 3 + m.phase * 9);
    }
    if (x < rx || x > rx + rw || y < ry - 0.2 || y > ry + rh) continue;
    const px = dx + ((x - rx) / rw) * dw, py = dy + ((y - ry) / rh) * dh;
    a = clamp01(a * Math.min(1.3, I) * (kind === "soul" ? 0.7 : 0.85));
    if (a < 0.03) continue;
    ctx.globalAlpha = a;
    if (kind === "bubble") {
      size *= 1.6;
      ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = Math.max(0.6, size * 0.18);
      ctx.beginPath(); ctx.arc(px, py, size, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.beginPath(); ctx.arc(px - size * 0.35, py - size * 0.35, size * 0.22, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    if (kind === "shard") {
      ctx.save(); ctx.translate(px, py); ctx.rotate(t * 1.5 + m.phase * 6);
      ctx.fillStyle = rgba(col, 1);
      ctx.beginPath(); ctx.moveTo(0, -size * 1.4); ctx.lineTo(size * 0.55, 0); ctx.lineTo(0, size * 1.4); ctx.lineTo(-size * 0.55, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
      continue;
    }
    const r = size * (kind === "soul" ? 1.5 : kind === "light" ? 1.6 : 1.2);
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, kind === "ember" ? "rgba(255,245,200,1)" : "rgba(255,255,255,0.95)");
    g.addColorStop(0.35, rgba(col, 0.85));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }
}

/** أشعة نور السماء خلف/فوق السفينة. */
function drawRays(ctx: CanvasRenderingContext2D, p: ShineProfile, t: number, I: number, dx: number, dy: number, dw: number, dh: number, region: [number, number, number, number]) {
  const [rx, ry, rw, rh] = region;
  const [bx, by, bw] = p.bbox;
  for (let i = 0; i < 4; i++) {
    const cx = bx + bw * (0.2 + i * 0.2 + 0.04 * Math.sin(t * 0.4 + i));
    const px = dx + ((cx - rx) / rw) * dw;
    const top = dy + ((by - 0.05 - ry) / rh) * dh;
    const len = dh * 0.75, wid = dw * 0.05;
    const a = clamp01((0.1 + 0.08 * Math.sin(t * 1.2 + i * 1.7)) * Math.min(1.4, I));
    const g = ctx.createLinearGradient(0, top, 0, top + len);
    g.addColorStop(0, `rgba(230,250,255,${a})`);
    g.addColorStop(1, "rgba(230,250,255,0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(px - wid * 0.3, top); ctx.lineTo(px + wid * 0.3, top);
    ctx.lineTo(px + wid, top + len); ctx.lineTo(px - wid, top + len); ctx.closePath();
    ctx.fill();
  }
}

/**
 * يرسم لمعة المستوى داخل المستطيل (dx,dy,dw,dh) بالتحويل الحالي للـ ctx.
 * المستطيل يمثل الصورة كاملة، أو region إن حُددت.
 */
export function drawShine(ctx: CanvasRenderingContext2D, p: ShineProfile, dx: number, dy: number, dw: number, dh: number, t: number, opt: ShineDraw) {
  const I = Math.max(0, opt.intensity) * (opt.alpha ?? 1);
  if (I <= 0.001 || dw < 4 || dh < 4) return;
  const st = STYLE[p.dominant];
  const region = opt.region ?? [0, 0, 1, 1];
  const [rx, ry, rw, rh] = region;
  const sx = rx * p.w, sy = ry * p.h, sw = Math.max(1, rw * p.w), sh = Math.max(1, rh * p.h);

  ctx.save();
  if (opt.clipBottom !== undefined && opt.clipBottom < 1) {
    ctx.beginPath();
    ctx.rect(dx - dw, dy - dh, dw * 3, dh + dh * opt.clipBottom);
    ctx.clip();
  }
  if (opt.flip) { ctx.translate(dx + dw, dy); ctx.scale(-1, 1); dx = 0; dy = 0; }
  ctx.globalCompositeOperation = "lighter";

  // 1) هالة الحدود
  if (p.rim && st.rim) {
    const pulse = 0.65 + 0.35 * Math.sin(t * st.rim.pulse * 1.6);
    ctx.globalAlpha = clamp01(st.rim.alpha * pulse * Math.min(1.4, I));
    ctx.drawImage(tinted(p, "rim", p.rim, st.rim.color), sx, sy, sw, sh, dx, dy, dw, dh);
  }

  // 2) أشعة السماء
  if (p.dominant === "celestial") drawRays(ctx, p, t, I, dx, dy, dw, dh, region);

  // 3) نبض الأحجار
  if (p.gems && st.gem) {
    const pulse = 0.55 + 0.45 * Math.sin(t * st.gem.speed * 2);
    ctx.globalAlpha = clamp01(st.gem.alpha * pulse * Math.min(1.4, I));
    ctx.drawImage(tinted(p, "gem", p.gems, st.gem.color), sx, sy, sw, sh, dx, dy, dw, dh);
  }

  // 4) شريط اللمعان على الزخارف
  paintSheen(p, st, t, I);
  ctx.globalAlpha = clamp01(Math.min(1.5, I));
  ctx.drawImage(p.work, sx, sy, sw, sh, dx, dy, dw, dh);

  // 5) الذهب المنصهر
  if (st.flow && p.flow && p.streams.length) {
    paintFlow(p, st, t, I);
    ctx.globalAlpha = 1;
    ctx.drawImage(p.work, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.globalAlpha = clamp01(0.55 * Math.min(1.5, I));
    ctx.drawImage(p.workSoft, sx / 2, sy / 2, sw / 2, sh / 2, dx, dy, dw, dh);
  }

  // 6) البريق
  const sp = st.sparks;
  const count = Math.min(p.sparks.length, Math.round(sp.count * (0.65 + 0.35 * I)));
  const unit = (dw / rw / 28) * sp.scale * (0.85 + 0.2 * I);
  for (let k = 0; k < count; k++) {
    const s = p.sparks[k]!;
    if (s.x < rx || s.x > rx + rw || s.y < ry || s.y > ry + rh) continue;
    let a = Math.sin((t / s.period) * Math.PI * 2 + s.phase);
    a = a > 0 ? Math.pow(a, sp.kind === "flare" ? 2 : 6) : 0;
    if (a < 0.02) continue;
    const px = dx + ((s.x - rx) / rw) * dw, py = dy + ((s.y - ry) / rh) * dh;
    const size = unit * s.size * (0.6 + 0.6 * a);
    ctx.globalAlpha = clamp01(a * Math.min(1.3, I));
    if (sp.spin) {
      ctx.save(); ctx.translate(px, py); ctx.rotate(t * 0.6 + s.phase);
      ctx.drawImage(s.sprite, -size, -size, size * 2, size * 2);
      ctx.restore();
    } else ctx.drawImage(s.sprite, px - size, py - size, size * 2, size * 2);
  }

  // 7) جزيئات المستوى (ثلج، فقاعات، شظايا، جمر، أرواح، أضواء)
  ctx.globalCompositeOperation = st.particle.kind === "bubble" ? "source-over" : "lighter";
  drawParticles(ctx, p, st, t, I, dx, dy, dw, dh, region);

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

/** وصف قصير لتأثير السفينة (للاستوديو). */
export function describeProfile(p: ShineProfile) {
  return `المستوى ${p.tier}: ${MATERIAL_LABEL[p.dominant]}`;
}
