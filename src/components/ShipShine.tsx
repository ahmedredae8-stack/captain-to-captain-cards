/**
 * ShipShine — طبقة اللمعة الذكية فوق صورة سفينة.
 *
 * <ShipShine src={صورة السفينة} intensity={1..1.75} tier={1..10} />
 *   لكل مستوى تأثير خاص (انظر src/lib/shipShine.ts). tier اختياري: يُقرأ من مسار الصورة إن لم يُعطَ.
 *   توضع داخل نفس الصندوق الذي فيه صورة السفينة (object-fit: contain) وتغطيه بالكامل.
 *
 * <FleetShineLayer engine={seaEngine} ships={{ "1": { intensity } }} />
 *   للمحيط: السفن مرسومة داخل محرك البحر (WebGL)، فالطبقة تقرأ مكان وزاوية وحجم كل سفينة
 *   من المحرك في كل إطار وترسم اللمعة فوقها بالضبط، وتختفي تحت خط الماء.
 */
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { SeaEngine } from "@/components/SeaScene";
import { analyzeShip, drawShine, onShineFrame, prefersReducedShine, profileNow, type ShineProfile } from "@/lib/shipShine";

// 1.5 تكفي لطبقة لمعة شفافة وتخفف الرسم على الهواتف ذات الشاشات الكثيفة
const DPR_CAP = 1.5;

function fitCanvas(c: HTMLCanvasElement, maxW = 900) {
  const r = c.getBoundingClientRect();
  const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
  let w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
  if (w > maxW) { h = Math.round(h * (maxW / w)); w = maxW; }
  if (w < 1 || h < 1) return null;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return { w, h, cssW: r.width, cssH: r.height };
}

/* ───────────── لمعة فوق صورة واحدة ───────────── */

export function ShipShine({
  src,
  intensity,
  className,
  style,
  flip,
  fadeMs = 600,
  tier,
}: {
  src: string | null | undefined;
  intensity: number;
  tier?: number | null | undefined;
  className?: string;
  style?: CSSProperties;
  flip?: boolean;
  fadeMs?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [profile, setProfile] = useState<ShineProfile | null>(() => profileNow(src, tier));
  const live = useRef({ intensity, flip, shownAt: 0, visible: true });
  live.current.intensity = intensity;
  live.current.flip = flip;

  useEffect(() => {
    let alive = true;
    setProfile(profileNow(src, tier));
    void analyzeShip(src, tier).then((p) => { if (alive) setProfile(p); });
    return () => { alive = false; };
  }, [src, tier]);

  useEffect(() => {
    const c = ref.current;
    if (!c || !profile) return;
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([e]) => { live.current.visible = !!e?.isIntersecting; }, { rootMargin: "80px" })
      : null;
    io?.observe(c);
    live.current.shownAt = performance.now();
    const reduced = prefersReducedShine();
    const paint = (t: number) => {
      const L = live.current;
      if (!L.visible) return;
      const size = fitCanvas(c, 720);
      if (!size) return;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      if (L.intensity <= 0) return;
      // object-fit: contain للصورة الكاملة
      const asp = profile.w / profile.h;
      let dw = size.w, dh = dw / asp;
      if (dh > size.h) { dh = size.h; dw = dh * asp; }
      const dx = (size.w - dw) / 2, dy = (size.h - dh) / 2;
      const fade = Math.min(1, (performance.now() - L.shownAt) / Math.max(1, fadeMs));
      drawShine(ctx, profile, dx, dy, dw, dh, reduced ? 1.2 : t, { intensity: L.intensity, alpha: fade, flip: !!L.flip });
    };
    if (reduced) { paint(1.2); return () => io?.disconnect(); }
    const off = onShineFrame(paint);
    return () => { off(); io?.disconnect(); };
  }, [profile, fadeMs]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={className}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 3, ...style }}
    />
  );
}

/* ───────────── لمعة فوق سفن محرك البحر ───────────── */

export type FleetShineTarget = { intensity: number; tier?: number | null | undefined };

export function FleetShineLayer({
  engine,
  ships,
  className,
}: {
  engine: RefObject<SeaEngine | null> | undefined;
  /** مفتاح = رقم السفينة (نفس data-sea-ship) */
  ships: Record<string, FleetShineTarget>;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const targets = useRef(ships);
  targets.current = ships;
  const fades = useRef(new Map<string, number>());

  useEffect(() => {
    const c = ref.current;
    if (!c || !engine) return;
    const reduced = prefersReducedShine();
    // أداء: لا نرسم شيئًا (ولا نقيس الشاشة) إذا لم تكن هناك لمعة ظاهرة على أي سفينة
    let drawn = false, fitMode = "", fitAge = 0;
    const paint = (t: number) => {
      const anyWanted = Object.values(targets.current).some((x) => (x?.intensity ?? 0) > 0);
      let anyFading = false;
      fades.current.forEach((v) => { if (v > 0.001) anyFading = true; });
      if (!anyWanted && !anyFading) {
        if (drawn) { c.getContext("2d")?.clearRect(0, 0, c.width, c.height); drawn = false; }
        return;
      }
      drawn = true;
      const eng = engine.current;
      const info = eng?.getShips?.();
      const size = fitCanvas(c, 1100);
      if (!size) return;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      if (!info || !info.canvas || !info.ships.length) return;

      // مكان محتوى قماش البحر على الشاشة (object-fit: cover/contain/fill)
      const sea = info.canvas;
      const sr = sea.getBoundingClientRect();
      const lr = c.getBoundingClientRect();
      if (!sr.width || !sr.height) return;
      // getComputedStyle مكلف جدًا لو استُدعي كل إطار — نقرأه مرة كل ثانيتين تقريبًا
      if (!fitMode || ++fitAge > 120) { fitMode = getComputedStyle(sea).objectFit; fitAge = 0; }
      const fit = fitMode;
      const iw = sea.width || 1, ih = sea.height || 1;
      let cw = sr.width, ch = sr.height, ox = 0, oy = 0;
      if (fit === "cover" || fit === "contain") {
        const s = fit === "cover" ? Math.max(sr.width / iw, sr.height / ih) : Math.min(sr.width / iw, sr.height / ih);
        cw = iw * s; ch = ih * s; ox = (sr.width - cw) / 2; oy = (sr.height - ch) / 2;
      }
      const k = size.w / size.cssW;
      const baseX = (sr.left - lr.left + ox) * k, baseY = (sr.top - lr.top + oy) * k;
      const sx = (cw * k) / info.space[0], sy = (ch * k) / info.space[1];

      for (const s of info.ships) {
        const target = targets.current[s.id];
        const want = target?.intensity ?? 0;
        if (!s.src) continue;
        const prof = profileNow(s.src, target?.tier);
        if (!prof) continue;
        // ظهور/اختفاء ناعم
        const prev = fades.current.get(s.id) ?? 0;
        const next = want > 0 ? Math.min(1, prev + 0.05) : Math.max(0, prev - 0.06);
        fades.current.set(s.id, next);
        if (next <= 0.001) continue;
        const wPx = s.w * info.space[0];
        const hPx = wPx * s.asp;
        ctx.save();
        ctx.translate(baseX + s.x * info.space[0] * sx, baseY + s.y * info.space[1] * sy);
        ctx.scale(sx, sy);
        ctx.rotate(s.angle);
        drawShine(ctx, prof, -wPx / 2, -s.wl * hPx, wPx, hPx, reduced ? 1.2 : t, {
          intensity: Math.max(want, 0.0001),
          alpha: next,
          region: s.region,
          flip: s.flip,
          clipBottom: s.wl,
        });
        ctx.restore();
      }
    };
    const off = onShineFrame(paint);
    return () => { off(); };
  }, [engine]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={className}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 6 }}
    />
  );
}
