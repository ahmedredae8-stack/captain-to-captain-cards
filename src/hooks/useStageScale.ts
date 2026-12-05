import { useCallback, useEffect, useState } from "react";

/**
 * مسرح اللعبة المرن — نفس المنظر على الهاتف الصغير والتابلت الكبير.
 *
 * بدل مسرح ثابت 704×1504 يقصّ أو يترك أشرطة كبيرة، المسرح يأخذ نسبة الشاشة نفسها ضمن حدود آمنة:
 *  - الهاتف الطويل جدًا (أنحف من 0.414): 704×1700 مع أشرطة صغيرة فوق وتحت.
 *  - الهواتف العادية (0.414 → 0.468): العرض 704 والارتفاع يمتد حتى 1700 — يملأ الشاشة.
 *  - الهواتف العريضة والتابلت الصغير (0.468 → 0.62): الارتفاع 1504 والعرض يمتد حتى 932 — يملأ الشاشة.
 *  - التابلت العريض والكمبيوتر (أعرض من 0.62): 932×1504 والأطراف خلفية البحر المموهة (أشرطة أصغر بكثير من قبل).
 *
 * لوحة البحر (صورة البحر + السفن + نقاط الضغط) تُرسم داخل «صندوق المشهد» بنسبة الصورة الأصلية 1428×2560،
 * فتبقى السفن ونقاط اللمس فوق نفس مكانها من البحر مهما تغيّر حجم المسرح.
 *
 * المتغيرات التي يضعها على العنصر المضيف:
 *   --stage-scale  مقياس التكبير    --stage-w / --stage-h   مقاس المسرح بالبكسل
 *   --scene-w / --scene-h  مقاس صندوق المشهد بالبكسل (يغطي المسرح دائمًا)
 *
 * يُرجع ref على شكل دالة: يعمل حتى لو ظهر العنصر بعد أول رسم (مثل محيط القبطان الزائر الذي يُرسم في portal).
 */
const SCENE_ASPECT = 1428 / 2560; // عرض/ارتفاع صورة البحر
const MIN_W = 704, MAX_W = 932;
const MIN_H = 1504, MAX_H = 1700;

export type StageSize = { w: number; h: number; scale: number; sceneW: number; sceneH: number };

export function computeStage(screenW: number, screenH: number): StageSize {
  const r = screenW / screenH;
  let w: number, h: number;
  if (r <= MIN_W / MAX_H) { w = MIN_W; h = MAX_H; }
  else if (r < MIN_W / MIN_H) { w = MIN_W; h = Math.round(MIN_W / r); }
  else if (r <= MAX_W / MIN_H) { h = MIN_H; w = Math.round(MIN_H * r); }
  else { w = MAX_W; h = MIN_H; }
  const scale = Math.min(screenW / w, screenH / h);
  const sceneW = Math.max(w, h * SCENE_ASPECT);
  const sceneH = sceneW / SCENE_ASPECT;
  return { w, h, scale, sceneW, sceneH };
}

/** منع التكبير بإصبعين وبـ Ctrl (النقر المزدوج يمنعه CSS: touch-action: manipulation) داخل شاشة اللعب (حتى لا تصغر اللعبة وتظهر خلفها شاشة بيضاء). */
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
  document.addEventListener("touchstart", stopMulti, { passive: false });
  document.addEventListener("touchmove", stopMulti, { passive: false });
  document.addEventListener("gesturestart", stopGesture, { passive: false } as AddEventListenerOptions);
  document.addEventListener("gesturechange", stopGesture, { passive: false } as AddEventListenerOptions);
  window.addEventListener("wheel", stopWheel, { passive: false });
  window.addEventListener("keydown", stopKeys);
  removeGuards = () => {
    html.classList.remove("game-locked");
    document.removeEventListener("touchstart", stopMulti);
    document.removeEventListener("touchmove", stopMulti);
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

export function useStageScale() {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => setHost(el), []);

  useEffect(() => {
    if (!host) return;
    installZoomGuards();

    let raf = 0;
    const fit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // نستخدم حجم العنصر نفسه (يغطي الشاشة) — وإن كان صفرًا نرجع لحجم نافذة المتصفح
        const w = host.clientWidth || window.innerWidth;
        const h = host.clientHeight || window.innerHeight;
        if (!w || !h) return;
        const s = computeStage(w, h);
        if (!Number.isFinite(s.scale) || s.scale <= 0) return;
        host.style.setProperty("--stage-scale", String(s.scale));
        host.style.setProperty("--stage-w", `${s.w}px`);
        host.style.setProperty("--stage-h", `${s.h}px`);
        host.style.setProperty("--scene-w", `${s.sceneW.toFixed(2)}px`);
        host.style.setProperty("--scene-h", `${s.sceneH.toFixed(2)}px`);
        host.style.setProperty("--stage-px", `${Math.round(s.w * s.scale)}px`);
        const ratio = w / h;
        host.classList.toggle("stage-wide", ratio > 0.62);
        host.classList.toggle("stage-phone", ratio <= 0.62 && w < 520);
        host.classList.add("stage-ready");
      });
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    window.visualViewport?.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", fit);
      window.visualViewport?.removeEventListener("resize", fit);
      uninstallZoomGuards();
    };
  }, [host]);

  return ref;
}
