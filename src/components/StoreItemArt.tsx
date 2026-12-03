/**
 * StoreItemArt — صورة منتج من المتجر. أولوية العرض:
 * 1) صورة رفعها الأدمن من الاستوديو بمفتاح store:<id>:idle
 * 2) صورة السلاح/الطاقم/الدرع الموجودة في اللعبة
 * 3) أيقونة احتياطية
 */
import { GameSprite } from "@/components/GameSprite";
import ShieldOverlay from "@/shields/ShieldOverlay";
import { CARDS } from "@/components/battle/BattleScreen";
import { CREW_ART_MAP, CREW_ART } from "@/lib/art";
import type { StoreItem } from "@/lib/storeCatalog";

const FALLBACK_ICON: Record<string, string> = {
  shrapnel: "💥", twin_cannon: "🔫", vip_missile: "🚀", dragon_cannon: "🐉", nuke: "☢️",
  cotton: "🕸️", nylon: "🕸️", steel: "⛓️", golden: "✨", poseidon: "🔱",
  icebox: "🧊", wood: "🪵", fridge: "❄️", royal: "👑",
};

export function StoreItemArt({ item, art, className }: { item: StoreItem; art: Record<string, string>; className?: string }) {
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
    return <span className="shield-thumb"><ShieldOverlay tier={tier} state="idle" width="100%" /></span>;
  }
  if (item.category === "gems") {
    return <GameSprite atlas="gem" index={Math.min(3, Number(item.art) || 0)} />;
  }
  return <span className="store-icon-art">{FALLBACK_ICON[item.art] ?? "⚓"}</span>;
}
