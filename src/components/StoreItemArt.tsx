/**
 * StoreItemArt — صورة منتج من المتجر. أولوية العرض:
 * 1) صورة رفعها الأدمن من الاستوديو بمفتاح store:<id>:idle
 * 2) صورة السلاح/الطاقم/الدرع الموجودة في اللعبة
 * 3) أيقونة احتياطية
 * منتجات اللمعة تعرض سفينة حية بمحرك اللمعة الذكية بنفس شدة المنتج.
 */
import "@/styles/ocean-actions.css";
import { useEffect, useState, type ReactNode } from "react";
import { GameSprite } from "@/components/GameSprite";
import ShieldOverlay, { type ShieldState } from "@/shields/ShieldOverlay";
import { CARDS } from "@/components/battle/BattleScreen";
import { CREW_ART_MAP, CREW_ART } from "@/lib/art";
import type { StoreItem } from "@/lib/storeCatalog";
import { ShipShine } from "@/components/ShipShine";
import { shineIntensity } from "@/lib/shipShine";

/** سفينة تحت الدرع في بطاقة المتجر — حسب قوة الدرع. */
const SHIELD_SAMPLE: Record<number, string> = {
  1: "/ships/tier-1/level_01_ship_03.png",
  2: "/ships/tier-3/level_03_ship_03.png",
  3: "/ships/tier-5/level_05_ship_03.png",
  4: "/ships/tier-8/level_08_ship_03.png",
  5: "/ships/tier-10/level_10_ship_03.png",
};

/**
 * عرض حي للدرع في المتجر: سفينة حقيقية والدرع يغطيها بالكامل،
 * ينزل من فوق لتحت، يتلقى ضربة، ثم يرتفع ويختفي — ويتكرر.
 */
function ShieldShowcase({ tier, className }: { tier: 1 | 2 | 3 | 4 | 5; className?: string | undefined }) {
  // الدرع يبقى ظاهرًا دائمًا في المتجر: ينزل مرة، ثم يتلقى ضربة كل ثانيتين ويهدأ — بلا اختفاء
  const [state, setState] = useState<ShieldState>("spawn");
  const [trigger, setTrigger] = useState(0);
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setState("idle"); return; }
    let step = 0;
    const seq = () => {
      step = (step + 1) % 3;
      setState(step === 1 ? (tier === 5 ? "reflect" : "hit") : "idle");
      setTrigger((n) => n + 1);
    };
    const first = window.setTimeout(() => setState("idle"), 700);
    const t = window.setInterval(seq, 1100);
    return () => { window.clearTimeout(first); window.clearInterval(t); };
  }, [tier]);
  return (
    <span className={`shield-showcase shield-showcase-t${tier} ${className ?? ""}`}>
      <img src={SHIELD_SAMPLE[tier]} alt="" loading="lazy" className="shield-showcase-ship" />
      <span className="shield-veil shield-veil-down shield-veil-show">
        <ShieldOverlay tier={tier} state={state} trigger={trigger} impact={{ x: 260, y: 120 }} width="150%" style={{ left: "50%", top: "86%", transform: "translate(-50%,-77%)" }} />
      </span>
      <span className="shield-showcase-badge" aria-hidden="true">🛡️ T{tier}</span>
    </span>
  );
}

/** سفن عرض لمنتجات اللمعة: لؤلؤ وذهب، كريستال، وسفينة الأساطير. */
const SHINE_SAMPLE: Record<string, string> = {
  "1": "/ships/tier-5/level_05_ship_03.png",
  "2": "/ships/tier-4/level_04_boss_07.png",
  "3": "/ships/tier-10/level_10_boss_09.png",
};

/**
 * صور المنتجات اليدوية: ضع ملف PNG باسم المنتج داخل  public/store-items/
 *   مثال: public/store-items/net-cotton.png  ← يظهر لمنتج «شبكة قطن»
 * أي منتج في src/data/store.json يقبل صورة بنفس اسم الـ id.
 * إذا الملف غير موجود تُستخدم صورة اللعبة الأصلية ثم الأيقونة الاحتياطية، فلا تظهر صورة مكسورة.
 */
export const productImagePath = (id: string) => `/store-items/${id}.png`;

/** صورة باقة الجواهر الاحتياطية من أطلس الجواهر (4 صور فقط): كل باقة تأخذ حجم يناسبها. */
const GEM_ATLAS_INDEX: Record<string, number> = {
  "gems-10": 0, "gems-30": 1, "gems-75": 1, "gems-150": 2, "gems-400": 2, "gems-1000": 3, "gems-2500": 3,
};

/** صورة تجرّب المصادر بالترتيب وتنتقل للتالي عند الفشل، ثم تعرض fallback. */
function ArtChain({ sources, fallback, className }: { sources: string[]; fallback: ReactNode; className?: string | undefined }) {
  const key = sources.join("|");
  const [step, setStep] = useState(0);
  useEffect(() => { setStep(0); }, [key]);
  const src = sources[step];
  if (!src) return <>{fallback}</>;
  return <img key={src} src={src} alt="" loading="lazy" className={className} onError={() => setStep((n) => n + 1)} />;
}

export function StoreItemArt({ item, art, className }: { item: StoreItem; art: Record<string, string>; className?: string }) {
  // 1) صورة الأدمن من الاستوديو  2) ملف public/store-items/<id>.png  3) صورة اللعبة/العرض الحي
  const custom = art[`store:${item.id}:idle`];
  const sources = [custom, productImagePath(item.id)].filter(Boolean) as string[];
  return <ArtChain sources={sources} className={className ?? "store-generated-art"} fallback={<BuiltInArt item={item} className={className} />} />;
}

function BuiltInArt({ item, className }: { item: StoreItem; className?: string | undefined }) {


  if (item.category === "weapon") {
    const card = CARDS.find((c) => c.id === item.art);
    if (card) return <img src={card.art} alt="" loading="lazy" className={className} />;
  }
  if (item.category === "crew") {
    const src = CREW_ART_MAP[item.art] ?? CREW_ART[item.sort % CREW_ART.length];
    return <img src={src} alt="" loading="lazy" className={className ?? "crew-photo"} />;
  }
  if (item.category === "armor") {
    const tier = Math.min(5, Math.max(1, Number(item.art) || 1)) as 1 | 2 | 3 | 4 | 5;
    return <ShieldShowcase tier={tier} className={className} />;
  }
  if (item.category === "shine") {
    const sample = SHINE_SAMPLE[item.art] ?? SHINE_SAMPLE["1"]!;
    return (
      <span className={className ?? "shine-thumb"} style={{ position: "relative", display: "block", width: "100%", aspectRatio: "8 / 5" }}>
        <img src={sample} alt="" loading="lazy" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }} />
        <ShipShine src={sample} intensity={shineIntensity(item.power)} />
      </span>
    );
  }
  if (item.category === "gems") {
    return <GameSprite atlas="gem" index={GEM_ATLAS_INDEX[item.id] ?? Math.min(3, Number(item.art) || 0)} />;
  }
  const ICON: Partial<Record<StoreItem["category"], string>> = { net: "🕸️", cooler: "🧊", crew: "🧑‍✈️" };
  return <span className="store-icon-art">{ICON[item.category] ?? "⚓"}</span>;
}
