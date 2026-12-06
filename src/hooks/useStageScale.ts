import { useCallback, useEffect, useRef } from "react";
import "@/styles/v11.css";

/**
 * مسرح اللعبة المرن — نفس المنظر الجميل على الهاتف الصغير والتابلت الكبير والكمبيوتر.
 *
 * المسرح «لوحة تصميم» بمقاس منطقي يُكبَّر/يُصغَّر كقطعة واحدة (transform: scale)، فتبقى النسب
 * بين السفن والهيدر والقائمة السفلية ثابتة على كل الأجهزة. الفرق عن النسخة القديمة:
 *
 *  1) الهاتف (أنحف من 0.6): عرض اللوحة 640 بدل 704 → كل العناصر أكبر ≈10% فلا تبدو اللعبة
 *     «مصغرة كوضع سطح المكتب». الارتفاع يتبع نسبة الشاشة فيملأها بلا أشرطة.
 *  2) التابلت (0.6 فأعرض): لوحة أقصر (TABLET_H = 1240 بدل 1504) والعرض يتبع الشاشة حتى 1128
 *     → المقياس يكبر ≈ 35–45% فتظهر السفن والهيدر والقائمة بحجم يناسب التابلت، لا بحجم الهاتف.
 *  3) الكمبيوتر والتابلت الأفقي: 1128×1240 في المنتصف والأطراف خلفية البحر المموهة.
 *  4) الحساب يتم «قبل أول رسم» (داخل ref) — هذا يمنع القفزة/التكبير الغريب عند فتح محيط قبطان،
 *     لأن المسرح كان يُرسم أول إطار بمقياس 1 (ضخم) ثم يصغر.
 *
 * المتغيرات على العنصر المضيف (و html كنسخة احتياطية لأي شاشة تُفتح لاحقاً):
 *   --stage-scale  --stage-w  --stage-h  --scene-w  --scene-h  --stage-px
 * عدّل PHONE_W لتكبير/تصغير الواجهة على الهواتف (أصغر = عناصر أكبر).
 */
const PHONE_W = 640;          // عرض لوحة الهاتف (كان 704)
const BASE_W = 704;           // عرض اللوحة الأصلي الذي صُممت عليه المسارات
const BASE_H = 1504;          // ارتفاع اللوحة الأصلي
const MAX_W = 1128;           // أقصى عرض (تابلت 3:4 يمتلئ بالكامل)
const TABLET_H = Math.round(BASE_H * 0.825); // ≈1240        // ارتفاع لوحة التابلت/الكمبيوتر: أصغر = كل شيء أكبر على الشاشات الكبيرة
const MIN_PHONE_H = 1180, MAX_PHONE_H = 1720;
/** نسبة مسافة الإبحار القديمة: --scene-w كان 839.06 على مسرح 704 */
const SAIL_RATIO = 839.06 / 704;

export type StageSize = { w: number; h: number; scale: number; sceneW: number; sceneH: number };

export function computeStage(screenW: number, screenH: number): StageSize {
  const r = screenW / screenH;
  let w: number, h: number;
  if (r < 0.6) {
    // هاتف عمودي: العرض ثابت والارتفاع يتبع الشاشة (ضمن حدود آمنة)
    w = r <= 0.5 ? PHONE_W : Math.round(PHONE_W + ((r - 0.5) / 0.1) * (BASE_W - PHONE_W));
    h = Math.round(Math.min(MAX_PHONE_H, Math.max(MIN_PHONE_H, w / r)));
  } else {
    // تابلت/كمبيوتر: لوحة أقصر فيكبر المقياس، والعرض يتبع الشاشة حتى MAX_W
    h = TABLET_H;
    w = Math.round(Math.min(MAX_W, Math.max(BASE_W, TABLET_H * r)));
  }
  const scale = Math.min(screenW / w, screenH / h);
  return { w, h, scale, sceneW: w * SAIL_RATIO, sceneH: h };
}

/* ── منع تصغير/تكبير صفحة اللعبة (يظهر خلفها أبيض) ─────────────────────── */
let guards = 0;
let removeGuards: (() => void) | null = null;
function installZoomGuards() {
  guards += 1;
  if (guards > 1 || typeof window === "undefined") return;
  const html = document.documentElement;
  html.classList.add("game-locked");
  const stopMulti = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
  const stopGesture = (e: Event) => e.preventDefault();
  const stopWheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); };
  const stopKeys = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && ["+", "-", "=", "0", "_"].includes(e.key)) e.preventDefault();
  };
  // منع النقر المزدوج السريع من تكبير الصفحة على iOS
  let lastTouch = 0;
  const stopDoubleTap = (e: TouchEvent) => {
    const now = Date.now();
    if (now - lastTouch < 300 && e.cancelable) e.preventDefault();
    lastTouch = now;
  };
  document.addEventListener("touchstart", stopMulti, { passive: false });
  document.addEventListener("touchmove", stopMulti, { passive: false });
  document.addEventListener("touchend", stopDoubleTap, { passive: false });
  document.addEventListener("gesturestart", stopGesture, { passive: false } as AddEventListenerOptions);
  document.addEventListener("gesturechange", stopGesture, { passive: false } as AddEventListenerOptions);
  window.addEventListener("wheel", stopWheel, { passive: false });
  window.addEventListener("keydown", stopKeys);
  removeGuards = () => {
    html.classList.remove("game-locked");
    document.removeEventListener("touchstart", stopMulti);
    document.removeEventListener("touchmove", stopMulti);
    document.removeEventListener("touchend", stopDoubleTap);
    document.removeEventListener("gesturestart", stopGesture);
    document.removeEventListener("gesturechange", stopGesture);
    window.removeEventListener("wheel", stopWheel);
    window.removeEventListener("keydown", stopKeys);
  };
}
function uninstallZoomGuards() {
  guards = Math.max(0, guards - 1);
  if (guards === 0 && removeGuards) { removeGuards(); removeGuards = null; }
}

/** مقاس الشاشة الفعلي: نستخدم visualViewport (لا يتأثر بشريط المتصفح) ثم حجم النافذة. */
function screenSize(host: HTMLElement | null) {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  // لو المستخدم كبّر الصفحة رغم المنع، نقيس على حجم التخطيط لا على الجزء المكبّر
  const zoomed = vv && Math.abs(vv.scale - 1) > 0.01;
  const w = (!zoomed && vv?.width) || host?.clientWidth || window.innerWidth;
  const h = (!zoomed && vv?.height) || host?.clientHeight || window.innerHeight;
  return { w: Math.round(w), h: Math.round(h) };
}

function apply(host: HTMLElement) {
  const { w, h } = screenSize(host);
  if (!w || !h) return;
  const s = computeStage(w, h);
  if (!Number.isFinite(s.scale) || s.scale <= 0) return;
  const vars: Record<string, string> = {
    "--stage-scale": String(s.scale),
    "--stage-w": `${s.w}px`,
    "--stage-h": `${s.h}px`,
    "--scene-w": `${s.sceneW.toFixed(2)}px`,
    "--scene-h": `${s.sceneH.toFixed(2)}px`,
    "--stage-px": `${Math.round(s.w * s.scale)}px`,
  };
  const root = document.documentElement;
  for (const [k, v] of Object.entries(vars)) { host.style.setProperty(k, v); root.style.setProperty(k, v); }
  const ratio = w / h;
  host.classList.toggle("stage-wide", ratio > 0.62);
  host.classList.toggle("stage-tablet", ratio >= 0.6 && ratio <= 1 && w >= 600);
  host.classList.toggle("stage-phone", ratio < 0.6 && w < 560);
  host.classList.add("stage-ready");
}

export function useStageScale() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cleanup = useRef<(() => void) | null>(null);

  const ref = useCallback((el: HTMLDivElement | null) => {
    cleanup.current?.();
    cleanup.current = null;
    hostRef.current = el;
    if (!el || typeof window === "undefined") return;

    // الحساب فوراً قبل أول رسم → لا قفزة ولا تكبير غريب عند فتح الشاشة
    apply(el);
    installZoomGuards();

    let raf = 0;
    const fit = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => apply(el)); };
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    window.visualViewport?.addEventListener("resize", fit);
    cleanup.current = () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      window.visualViewport?.removeEventListener("resize", fit);
      uninstallZoomGuards();
    };
  }, []);

  useEffect(() => () => { cleanup.current?.(); cleanup.current = null; }, []);

  return ref;
}
