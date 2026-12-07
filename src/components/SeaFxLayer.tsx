/**
 * SeaFxLayer — يربط محرك تأثيرات الخلفيات (src/components/seaFx.js) داخل اللعبة فوق بحر WebGL.
 *
 *  • الحالة تُختار تلقائياً:
 *      - نهار دائمًا (أُلغي وضع ضوء القمر/الليل بطلب صاحب اللعبة — يوفّر تحميل خلفية ثانية بعد المقدمة).
 *      - محروق: إذا دُمّرت السفن الثلاث كلها في هذا المحيط → تحترق الجزيرة (نهار محروق / ليل محروق).
 *  • خلفية بحر WebGL تتبدّل لنفس النسخة (bg-night / bg-burned-day ...) فالمشهد والتأثيرات متطابقة.
 *  • المطر والبرق من إعدادات الأدمن (useWeather) — يراه كل اللاعبين لحظياً.
 *  • أماكن السفن تُمسح من طبقة التأثيرات الخلفية، فلا يُرسم انعكاس أو لمعان ماء فوق السفن.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import type { SeaEngine } from "@/components/SeaScene";
import { createSeaFx } from "@/components/seaFx";
import { useWeather } from "@/lib/weather";
import { deviceTier, gfxPaused, onGfxPause } from "@/lib/perf";

type Mode = "day" | "night" | "burned-day" | "burned-night";
type FxCfg = { sea: string; files: Record<string, string | null> } & Record<string, unknown>;

const configs = import.meta.glob("../data/seaFx/*.json", { import: "default" }) as Record<string, () => Promise<FxCfg>>;
const loadCfg = (sea: string) => {
  const key = Object.keys(configs).find((k) => k.endsWith(`/${sea}.json`));
  return key ? configs[key]!() : Promise.resolve(null);
};


const shipImgs = new Map<string, HTMLImageElement>();
const shipImg = (src: string) => {
  let i = shipImgs.get(src); if (!i) { i = new Image(); i.src = src; shipImgs.set(src, i); }
  return i.complete && i.naturalWidth ? i : null;
};

export function SeaFxLayer({ engine, burned }: { engine: RefObject<SeaEngine | null> | undefined; burned: boolean }) {
  const backRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<ReturnType<typeof createSeaFx> | null>(null);
  const cfgRef = useRef<FxCfg | null>(null);
  const [sea, setSea] = useState<string | null>(null);
  const [ready, setReady] = useState(0);
  const [fxOn, setFxOn] = useState(false);
  const rects = useRef<{ at: number; cr: DOMRect; sr: DOMRect } | null>(null);
  const weather = useWeather();
  // بدون ليل/ضوء قمر: نهار دائمًا، ومحروق نهارًا إذا غرقت السفن الثلاث
  const mode: Mode = burned ? "burned-day" : "day";

  // البحر المعروض الآن (يتغير من الاستوديو أو عند زيارة محيط آخر)
  useEffect(() => {
    const read = () => { const id = engine?.current?.getTheme?.()?.id ?? null; setSea((cur) => (cur === id ? cur : id)); };
    read();
    const t = window.setInterval(read, 600);
    return () => window.clearInterval(t);
  }, [engine]);

  // تشغيل المحرك مرة واحدة
  useEffect(() => {
    const backCanvas = backRef.current, frontCanvas = frontRef.current;
    if (!backCanvas || !frontCanvas) return;
    const fx = createSeaFx({
      backCanvas, frontCanvas,
      onThunder: ({ intensity }: { intensity: number }) => {
        if (localStorage.getItem("bay:muted") === "1") return;
        try { const a = new Audio("/sfx/thunder.mp3"); a.volume = Math.min(1, 0.35 + intensity * 0.5); void a.play().catch(() => undefined); } catch { /* بلا صوت */ }
      },
      // مسح أماكن السفن من الطبقة الخلفية (فوق خط الماء)
      // أداء: قياس مكان القماشين كل نصف ثانية بدل كل إطار (كان يجبر المتصفح على إعادة حساب الصفحة 60 مرة/ث)
      occlude: (ctx: CanvasRenderingContext2D) => {
        const info = engine?.current?.getShips?.();
        if (!info?.ships.length) return;
        const t = performance.now();
        if (!rects.current || t - rects.current.at > 500) {
          rects.current = { at: t, cr: backCanvas.getBoundingClientRect(), sr: info.canvas.getBoundingClientRect() };
        }
        const { cr, sr } = rects.current;
        if (!sr.width || !cr.width) return;
        const [IW, IH] = info.space, sx = sr.width / IW, sy = sr.height / IH, ox = sr.left - cr.left, oy = sr.top - cr.top;
        for (const s of info.ships) {
          const im = shipImg(s.src); if (!im) continue;
          const wPx = s.w * IW, hPx = wPx * s.asp, [rx, ry, rw, rh] = s.region, Wf = wPx / (rw || 1), Hf = hPx / (rh || 1);
          ctx.save();
          ctx.translate(ox + s.x * IW * sx, oy + s.y * IH * sy); ctx.scale(sx, sy); ctx.rotate(s.angle);
          ctx.beginPath(); ctx.rect(-wPx, -hPx * 2, wPx * 2, hPx * 2 + hPx * 0.08); ctx.clip();
          if (s.flip) ctx.scale(-1, 1);
          ctx.drawImage(im, -wPx / 2 - rx * Wf, -s.wl * hPx - ry * Hf, Wf, Hf);
          ctx.restore();
        }
      },
    });
    fx.setQuality(deviceTier() === "high" && !window.matchMedia("(max-width: 520px)").matches ? "high" : "low");
    fxRef.current = fx;
    setFxOn(true);
    // البحر الرئيسي مغطى بنافذة/زيارة/معركة ⇒ أوقف التأثيرات تمامًا
    const pausable = engine?.current?.pausable ?? false;
    const applyPause = (p: boolean) => { if (p) fx.pause(); else fx.resume(); };
    const off = pausable ? onGfxPause(applyPause) : () => undefined;
    if (pausable && gfxPaused()) fx.pause();
    return () => { off(); fx.destroy(); fxRef.current = null; setFxOn(false); };
  }, [engine]);

  // تحميل إعدادات البحر
  useEffect(() => {
    if (!sea || !fxRef.current) return;
    let alive = true;
    void loadCfg(sea).then(async (cfg) => {
      if (!alive) return;
      cfgRef.current = cfg;
      if (!cfg) { engine?.current?.setBackground?.(null); return; }
      await fxRef.current?.setScene(cfg);
      if (alive) setReady((n) => n + 1);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [sea, engine, fxOn]);

  // الحالة + تبديل خلفية WebGL لنفس النسخة
  useEffect(() => {
    const fx = fxRef.current, cfg = cfgRef.current;
    if (!fx) return;
    fx.setMode(mode);
    if (!cfg) { engine?.current?.setBackground?.(null); return; }
    const files = cfg.files ?? {};
    const n = mode.endsWith("night");
    let key: string = mode;
    if (!files[key]) key = n ? (files["burned-night"] && mode.startsWith("burned") ? "burned-night" : "night") : "day";
    const file = key === "day" ? null : (files[key] ?? null);
    engine?.current?.setBackground?.(file);
  }, [mode, ready, fxOn, engine]);

  // الطقس من الأدمن
  useEffect(() => {
    const fx = fxRef.current;
    if (!fx) return;
    if (weather.mode === "on") fx.setWeather({ auto: false, rain: weather.rain, lightning: weather.lightning });
    else if (weather.mode === "auto") fx.setWeather({ auto: true, lightning: weather.lightning });
    else fx.setWeather({ auto: false, rain: 0, lightning: false });
  }, [weather.mode, weather.rain, weather.lightning, ready, fxOn]);

  return (
    <>
      <canvas ref={backRef} aria-hidden="true" className="sea-fx-canvas sea-fx-back" />
      <canvas ref={frontRef} aria-hidden="true" className="sea-fx-canvas sea-fx-front" />
    </>
  );
}
