/**
 * StoreItemArt — صورة منتج من المتجر. أولوية العرض:
 * 1) صورة رفعها الأدمن من الاستوديو بمفتاح store:<id>:idle
 * 2) صورة السلاح/الطاقم/الدرع الموجودة في اللعبة
 * 3) أيقونة احتياطية
 * منتجات اللمعة تعرض سفينة حية بمحرك اللمعة الذكية بنفس شدة المنتج.
 */
import { useEffect, useState } from "react";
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
  const [state, setState] = useState<ShieldState>("spawn");
  const [trigger, setTrigger] = useState(0);
  const [phase, setPhase] = useState<"down" | "up">("down");
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setState("idle"); return; }
    let step = 0;
    const seq = () => {
      step = (step + 1) % 4;
      if (step === 0) { setPhase("down"); setState("spawn"); }
      else if (step === 1) setState(tier === 5 ? "reflect" : "hit");
      else if (step === 2) setState("idle");
      else setPhase("up");
      setTrigger((n) => n + 1);
    };
    const t = window.setInterval(seq, 1300);
    return () => window.clearInterval(t);
  }, [tier]);
  return (
    <span className={`shield-showcase ${className ?? ""}`}>
      <img src={SHIELD_SAMPLE[tier]} alt="" loading="lazy" className="shield-showcase-ship" />
      <span className={phase === "down" ? "shield-veil shield-veil-down" : "shield-veil shield-veil-up"} key={phase}>
        <ShieldOverlay tier={tier} state={state} trigger={trigger} impact={{ x: 260, y: 120 }} width="118%" />
      </span>
    </span>
  );
}

/** سفن عرض لمنتجات اللمعة: لؤلؤ وذهب، كريستال، وسفينة الأساطير. */
const SHINE_SAMPLE: Record<string, string> = {
  "1": "/ships/tier-5/level_05_ship_03.png",
  "2": "/ships/tier-4/level_04_boss_07.png",
  "3": "/ships/tier-10/level_10_boss_09.png",
};

const PRODUCT_ART: Record<string, string> = {
  "net-cotton": "/store-items/net-cotton.png",
  "net-nylon": "/store-items/net-nylon.png",
  "net-steel": "/store-items/net-steel.png",
  "net-golden": "/store-items/net-golden.png",
  "net-poseidon": "/store-items/net-poseidon.png",
  "cooler-icebox": "/store-items/cooler-icebox.png",
  "cooler-wood": "/store-items/cooler-wood.png",
  "cooler-fridge": "/store-items/cooler-fridge.png",
  "cooler-royal": "/store-items/cooler-royal.png",
  "crew-navigator": "/store-items/crew-navigator.png",
  "crew-fisher-master": "/store-items/crew-fisher-master.png",
  "crew-guard-elite": "/store-items/crew-guard-elite.png",
  "gems-150": "/store-items/gems-150.png",
  "gems-400": "/store-items/gems-400.png",
  "gems-1000": "/store-items/gems-1000.png",
  "gems-2500": "/store-items/gems-2500.png",
};

export function StoreItemArt({ item, art, className }: { item: StoreItem; art: Record<string, string>; className?: string }) {
  const productArt = PRODUCT_ART[item.id];
  if (productArt) return <img src={productArt} alt="" loading="lazy" className={className ?? "store-generated-art"} />;

  const custom = art[`store:${item.id}:idle`];
  if (custom) return <img src={custom} alt="" loading="lazy" className={className} />;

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
    return <GameSprite atlas="gem" index={Math.min(3, Number(item.art) || 0)} />;
  }
  return <span className="store-icon-art">⚓</span>;
}
