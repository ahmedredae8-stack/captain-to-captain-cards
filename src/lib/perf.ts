/**
 * perf.ts — ميزانية الرسم الموحدة للعبة كلها.
 *
 * كل طبقات الرسم (البحر WebGL، تأثيرات الخلفية، الأسلحة، اللمعة، الضرر) تسأل هنا:
 *   • gfxDpr()        كم بكسل حقيقي لكل بكسل شاشة (الهاتف الضعيف = 1، القوي = 1.5 كحد أقصى)
 *   • capDpr(w, h, n) نفس الشيء مع سقف لعدد البكسلات حتى لا ينفد ذاكرة الرسم في iPhone
 *   • gfxPaused()     هل البحر الرئيسي مخفي خلف نافذة/زيارة/معركة؟ إذا نعم نوقف الرسم بالكامل
 *
 * السبب: كانت كل طبقة ترسم بدقة 2× وبحجم الشاشة الكاملة وفي نفس الوقت، فيمتلئ معالج الرسم
 * وتختفي قذائف الأسلحة على iPhone لأن ذاكرة الـ Canvas تنفد.
 */

type Listener = (paused: boolean) => void;

let cachedTier: "low" | "mid" | "high" | null = null;

/** تقدير قوة الجهاز مرة واحدة: الأنوية + الذاكرة + إعداد «جودة الرسوم» من الإعدادات. */
export function deviceTier(): "low" | "mid" | "high" {
  if (cachedTier) return cachedTier;
  if (typeof window === "undefined") return "mid";
  let pref = "high";
  try { pref = localStorage.getItem("ib.quality") || "high"; } catch { /* storage blocked */ }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency || 4;
  const mem = nav.deviceMemory || 4;
  const phone = window.matchMedia?.("(max-width: 820px)").matches ?? false;
  let tier: "low" | "mid" | "high" = "high";
  if (pref === "low" || cores <= 4 || mem <= 3) tier = "low";
  else if (pref === "mid" || phone || mem <= 4) tier = "mid";
  cachedTier = tier;
  return tier;
}

/** يعاد حسابه عند تغيير «جودة الرسوم» من الإعدادات. */
export function resetDeviceTier() { cachedTier = null; }

/** دقة الرسم: الهاتف الضعيف 1، المتوسط 1.25، القوي 1.5 (لا 2 أبدًا — الفرق غير مرئي والتكلفة ضعف). */
export function gfxDpr(): number {
  if (typeof window === "undefined") return 1;
  const real = window.devicePixelRatio || 1;
  const t = deviceTier();
  const cap = t === "low" ? 1 : t === "mid" ? 1.25 : 1.5;
  return Math.max(1, Math.min(real, cap));
}

/** نفس gfxDpr لكن لا يتجاوز maxPixels بكسل للـ Canvas الواحد (حماية ذاكرة iPhone). */
export function capDpr(cssW: number, cssH: number, maxPixels = 1_300_000): number {
  const d = gfxDpr();
  const area = Math.max(1, cssW * cssH);
  const fit = Math.sqrt(maxPixels / area);
  return Math.max(0.5, Math.min(d, fit));
}

/* ───────── إيقاف رسم البحر الرئيسي عندما يكون مخفيًا ───────── */

let paused = false;
const listeners = new Set<Listener>();

export function gfxPaused() { return paused; }

export function setGfxPaused(next: boolean) {
  if (paused === next) return;
  paused = next;
  listeners.forEach((fn) => { try { fn(paused); } catch { /* listener must not break others */ } });
}

export function onGfxPause(fn: Listener) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** تشغيل مهمة عندما يكون المتصفح متفرغًا (بدون تجميد اللمس). */
export function whenIdle(fn: () => void, timeout = 1500) {
  if (typeof window === "undefined") return;
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout });
  else window.setTimeout(fn, 200);
}
