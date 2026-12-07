/**
 * ShipConditionLayer — تأثيرات حالة السفن داخل البحر، لكل محيط (محيطك ومحيط أي خصم):
 *  • أثناء الضرب: وميض اصطدام + دخان ضرر يزيد كلما قلت الصحة، ونار صغيرة تحت 50%،
 *    وسخام يغمق خشب السفينة تدريجياً.
 *  • التدمير الكامل (الصحة 0): نفس تأثير «مدمّرة» في معاينة استوديو الأدمن —
 *    حطام يتطاير، السفينة تتشقق لأربع قطع محروقة وتميل وتغوص، نار ودخان أسود وجمر.
 *  • الإصلاح: نفس ضوء الإصلاح الحلزوني من المعاينة.
 *
 * مكان كل سفينة وزاويتها تُقرأ من محرك البحر في كل إطار (مثل طبقة اللمعة)، فالتأثير يلتصق بالسفينة وهي تتمايل.
 */
import { capDpr, gfxPaused } from "@/lib/perf";
import { useEffect, useRef, type RefObject } from "react";
import type { SeaEngine } from "@/components/SeaScene";
import {
  REPAIR_FX_MS, drawBrokenShip, drawDebris, drawEmbers, drawFire, drawImpactGlow, drawRepairBehind, drawRepairFront,
  drawSmokeBehind, effectPower, smoothFx,
} from "@/lib/shipConditionFx";

export type ShipCondition = {
  /** نفس data-sea-ship */
  id: string;
  src: string;
  tier: number | null;
  /** الصحة الحالية ÷ القصوى (0..1) */
  ratio: number;
  wrecked: boolean;
  /** لحظة الغرق (0 = كانت غارقة قبل فتح المحيط فتظهر مكسورة مباشرة بلا انفجار) */
  wreckedAt: number;
  hitAt: number;
  repairAt: number;
  repairFromBroken: boolean;
};

type Xf = { id: string; src: string; flip: boolean; region: [number, number, number, number]; x: number; y: number; w: number; asp: number; wl: number; angle: number };

const imgs = new Map<string, HTMLImageElement>();
function img(src: string) {
  let i = imgs.get(src);
  if (!i) { i = new Image(); i.decoding = "async"; i.src = src; imgs.set(src, i); }
  return i.complete && i.naturalWidth ? i : null;
}
/** حدود الهيكل داخل الصورة (لو السفينة مخفية من المحرك ولم نرَ موضعها بعد) */
const boxes = new Map<string, [number, number, number, number]>();
function bbox(im: HTMLImageElement) {
  const hit = boxes.get(im.src); if (hit) return hit;
  const k = Math.min(1, 256 / im.naturalWidth), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(im, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (d[(y * w + xx) * 4 + 3]! > 24) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const b: [number, number, number, number] = x1 > x0 ? [x0 / w, y0 / h, (x1 - x0 + 1) / w, (y1 - y0 + 1) / h] : [0, 0, 1, 1];
  boxes.set(im.src, b); return b;
}
/** نسخة محروقة من صورة السفينة: رمادية داكنة بلون الفحم (بدون ctx.filter حتى تعمل على سفاري). */
const burnt = new Map<string, HTMLCanvasElement>();
function burntOf(im: HTMLImageElement, level: number) {
  const key = im.src + "|" + level; const hit = burnt.get(key); if (hit) return hit;
  const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext("2d")!; x.drawImage(im, 0, 0);
  x.globalCompositeOperation = "saturation"; x.globalAlpha = 0.86 * level; x.fillStyle = "#808080"; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = "multiply"; x.globalAlpha = 0.62 * level; x.fillStyle = "#5a4a3c"; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = "destination-in"; x.globalAlpha = 1; x.drawImage(im, 0, 0);
  burnt.set(key, c); return c;
}

export function ShipConditionLayer({ engine, host, ships }: {
  engine: RefObject<SeaEngine | null> | undefined;
  host: RefObject<HTMLDivElement | null>;
  ships: ShipCondition[];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef(ships);
  live.current = ships;
  const lastXf = useRef(new Map<string, Xf>());

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const back = document.createElement("canvas");
    let raf = 0, lastPaint = 0, dirty = true;
    const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

    const paint = (now: number) => {
      raf = requestAnimationFrame(paint);
      if (now - lastPaint < 1000 / 30) return; // 30 إطار تكفي للدخان والنار
      lastPaint = now;
      const list = live.current;
      // أداء: لا شيء يُرسم (كل السفن سليمة) ⇒ امسح مرة واحدة ثم لا تقِس ولا ترسم
      const active = list.filter((s) => s.wrecked || s.ratio < 0.999 || now - toPerf(s.repairAt) < REPAIR_FX_MS || now - toPerf(s.hitAt) < 600);
      if (!active.length || (engine?.current?.pausable && gfxPaused())) {
        if (dirty) { c.getContext("2d")?.clearRect(0, 0, c.width, c.height); dirty = false; }
        return;
      }
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const r = c.getBoundingClientRect();
      if (!r.width) return;
      const dpr = capDpr(r.width, r.height);
      const cw = Math.max(1, Math.round(r.width * dpr)), ch = Math.max(1, Math.round(r.height * dpr));
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      if (back.width !== cw || back.height !== ch) { back.width = cw; back.height = ch; }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cw, ch);
      dirty = true;

      // مكان قماش البحر على الشاشة
      const info = engine?.current?.getShips?.() ?? null;
      const sea = (info?.canvas as HTMLCanvasElement | undefined) ?? host.current;
      if (!sea) return;
      const sr = sea.getBoundingClientRect();
      const IW = info?.space[0] ?? 1080, IH = info?.space[1] ?? 1935;
      const k = cw / r.width;
      const baseX = (sr.left - r.left) * k, baseY = (sr.top - r.top) * k;
      const sx = (sr.width * k) / IW, sy = (sr.height * k) / IH;
      const xfs = new Map<string, Xf>();
      for (const s of (info?.ships ?? []) as Xf[]) { xfs.set(s.id, s); lastXf.current.set(s.id, s); }

      const bx = back.getContext("2d")!;
      bx.setTransform(1, 0, 0, 1, 0, 0); bx.clearRect(0, 0, cw, ch);
      const items: { s: ShipCondition; xf: Xf; im: HTMLImageElement }[] = [];
      for (const s of active) {
        const im = img(s.src); if (!im) continue;
        let xf = xfs.get(s.id) ?? lastXf.current.get(s.id) ?? null;
        if (!xf) xf = fromDom(s, im, host.current, sr);
        if (!xf) continue;
        items.push({ s, xf, im });
      }

      // يحوّل سياق الرسم لإطار صورة السفينة الكاملة (نفس إطار معاينة الأدمن)
      const enter = (g: CanvasRenderingContext2D, xf: Xf, im: HTMLImageElement, extra?: (W: number, H: number) => void) => {
        const wPx = xf.w * IW, hPx = wPx * xf.asp;
        const [rx, ry, rw, rh] = xf.region;
        const Wf = wPx / (rw || 1), Hf = hPx / (rh || 1);
        g.translate(baseX + xf.x * IW * sx, baseY + xf.y * IH * sy);
        g.scale(sx, sy); g.rotate(xf.angle);
        if (xf.flip) g.scale(-1, 1);
        g.translate(-wPx / 2 - rx * Wf, -xf.wl * hPx - ry * Hf);
        extra?.(Wf, Hf);
        return { W: Wf, H: Hf, wlY: ry * Hf + xf.wl * hPx, _im: im };
      };

      /* ── 1) خلف السفينة: دخان، وميض الاصطدام، نار التدمير، ضوء الإصلاح ── */
      for (const { s, xf, im } of items) {
        const power = effectPower(s.tier);
        bx.save();
        const { W, H } = enter(bx, xf, im);
        const hitP = toPerf(s.hitAt), wrP = s.wreckedAt ? toPerf(s.wreckedAt) : now - 60_000, repP = toPerf(s.repairAt);
        if (s.wrecked) {
          drawSmokeBehind(bx, W, H, now, power, wrP, true);
          drawImpactGlow(bx, W, H, now, wrP);
          drawFire(bx, W, H, now, power, (now - wrP) / 1000);
        } else {
          const dmg = 1 - s.ratio;
          if (dmg > 0.04) drawSmokeBehind(bx, W, H, now, power, 0, false, 0.4 + dmg * 1.4);
          drawImpactGlow(bx, W, H, now, hitP);
          if (now - repP < REPAIR_FX_MS) drawRepairBehind(bx, W, H, now, power, repP, s.repairFromBroken);
        }
        bx.restore();
      }
      // نمسح شكل السفن السليمة من طبقة «الخلف» حتى يظهر الدخان والنار خلفها فعلاً
      bx.save(); bx.globalCompositeOperation = "destination-out";
      for (const { s, xf, im } of items) {
        if (s.wrecked) continue;
        bx.save(); const { W, H, wlY } = enter(bx, xf, im);
        bx.beginPath(); bx.rect(-W, -H, W * 3, H + wlY); bx.clip();
        bx.drawImage(im, 0, 0, W, H); bx.restore();
      }
      bx.restore();
      ctx.drawImage(back, 0, 0);

      /* ── 2) السفينة نفسها: سخام على السليمة، وقطع محروقة للمدمرة ── */
      for (const { s, xf, im } of items) {
        const power = effectPower(s.tier);
        ctx.save();
        const { W, H, wlY } = enter(ctx, xf, im);
        if (s.wrecked) {
          const wrP = s.wreckedAt ? toPerf(s.wreckedAt) : now - 60_000;
          const onset = smoothFx((now - wrP) / 420);
          const split = s.wreckedAt ? smoothFx((now - wrP) / 820) : 1;
          const sink = Math.min(1, (now - wrP) / 1900);
          // خط الماء: ما تحته يختفي فتبدو السفينة تغرق فعلاً
          ctx.beginPath(); ctx.rect(-W, -H, W * 3, H + wlY + H * 0.012); ctx.clip();
          ctx.translate(W * 0.5, H * 0.5 + H * 0.058 * sink + Math.sin(now * 0.0011) * H * 0.006);
          ctx.rotate(0.075 * sink + Math.sin(now * 0.0009) * 0.01);
          ctx.translate(-W * 0.5, -H * 0.5);
          drawBrokenShip(ctx, burntOf(im, onset > 0.98 ? 1 : Math.round(onset * 4) / 4), W, H, split);
        } else if (s.ratio < 0.97) {
          const soot = Math.min(0.62, (1 - s.ratio) * 0.75);
          ctx.beginPath(); ctx.rect(-W, -H, W * 3, H + wlY); ctx.clip();
          ctx.globalAlpha = soot; ctx.drawImage(burntOf(im, 1), 0, 0, W, H);
        }
        ctx.restore();
      }

      /* ── 3) أمام السفينة: حطام وجمر، نار صغيرة للمتضررة، شرارات الإصلاح ── */
      for (const { s, xf, im } of items) {
        const power = effectPower(s.tier);
        ctx.save();
        const { W, H } = enter(ctx, xf, im);
        if (s.wrecked) {
          const wrP = s.wreckedAt ? toPerf(s.wreckedAt) : now - 60_000, el = (now - wrP) / 1000;
          if (s.wreckedAt && !reduced) drawDebris(ctx, W, H, el);
          drawEmbers(ctx, W, H, now, power, el, reduced ? 10 : 30);
        } else {
          if (s.ratio < 0.5) {
            const heat = (0.5 - s.ratio) / 0.5; // 0 → 1
            const sites = heat > 0.6 ? [0.36, 0.55, 0.7] : heat > 0.25 ? [0.42, 0.63] : [0.52];
            drawFire(ctx, W, H, now, power * 0.7, 10, sites, 0.42 + heat * 0.3);
            drawEmbers(ctx, W, H, now, power * 0.5, now / 1000, 8);
          }
          const repP = toPerf(s.repairAt);
          if (now - repP < REPAIR_FX_MS) drawRepairFront(ctx, W, H, now, power, repP, s.repairFromBroken);
        }
        ctx.restore();
      }
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [engine, host]);

  return <canvas ref={ref} aria-hidden="true" className="ship-condition-layer" />;
}

/** الأوقات القادمة من الخادم بتوقيت Date.now؛ الرسم بتوقيت performance.now */
function toPerf(ms: number) {
  if (!ms) return -1e12;
  return performance.now() - (Date.now() - ms);
}

/** موضع سفينة مخفية من المحرك (غارقة منذ فتح المحيط) من عنصرها في الصفحة — نفس معادلة FishingFleet. */
function fromDom(s: ShipCondition, im: HTMLImageElement, host: HTMLDivElement | null, sr: DOMRect): Xf | null {
  const el = host?.querySelector<HTMLElement>(`[data-sea-ship="${s.id}"]`);
  if (!el || !sr.width) return null;
  const b = el.getBoundingClientRect();
  const region = bbox(im);
  const w = (b.width / sr.width) * 0.92;
  const asp = (region[3] * im.naturalHeight) / Math.max(1, region[2] * im.naturalWidth);
  return {
    id: s.id, src: s.src, flip: el.dataset["shipFlip"] === "1", region,
    x: (b.left + b.width / 2 - sr.left) / sr.width,
    y: (b.top + b.height * 0.72 - sr.top) / sr.height,
    w, asp, wl: 0.86, angle: 0,
  };
}
