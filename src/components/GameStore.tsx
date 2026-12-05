import { useMemo, useState, useEffect } from "react";
import { Anchor, Check, Crown, Fish, Frame, Gem, Minus, Plus, Shield, ShipWheel, Snowflake, Sparkles, Swords, Users, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CAPTAINS } from "@/lib/art";
import { StoreItemArt } from "@/components/StoreItemArt";
import { CATEGORY_LABEL, ROLE_ICON, itemsOf, isGear, type StoreCategory, type StoreItem } from "@/lib/storeCatalog";
import { buyStoreItem, equipGear, useGear } from "@/lib/gear";
import { useLivePrices, hiddenStoreItems } from "@/lib/livePrices";
import "@/styles/game-systems.css";
import { FramesTab } from "@/components/FramesTab";

import shieldData from "@/shields/shields.json";
import SeaScene from "@/components/SeaScene";
import { resolveShipArtwork } from "@/lib/shipArtwork";
import { SEA_WORLDS, getSeaWorld, loadSeaWorldId, saveSeaWorldId } from "@/lib/seaWorld";

type ShieldInfo = { tier: 1 | 2 | 3 | 4 | 5; id: string; name_ar: string; blocks: string[]; hits: number; reflect: number };
export const SHIELDS = shieldData.shields as unknown as ShieldInfo[];
const BLOCK_AR: Record<string, string> = { kinetic: "المقذوفات", fire: "النار", ice: "الجليد", electric: "البرق", pierce: "الاختراق", ultimate: "الضربة القاضية" };

function SeaWorlds({ playerId, ships, art }: { playerId?: string | undefined; ships: LiveShip[]; art: ReturnType<typeof useArtworkMap> }) {
  const [id, setId] = useState(SEA_WORLDS[0]!.id);
  const [shipCode, setShipCode] = useState(fleetCatalog[0]?.code ?? "T01_01");
  const [lanes, setLanes] = useState(defaultLanes);
  useEffect(() => {
    setId(loadSeaWorldId());
    setShipCode(getEquippedShipCode());
    const onShipChange = (event: Event) => {
      const code = (event as CustomEvent<{ code?: string }>).detail?.code;
      setShipCode(typeof code === "string" ? code : getEquippedShipCode());
    };
    window.addEventListener("tos:active-ship-changed", onShipChange);
    return () => window.removeEventListener("tos:active-ship-changed", onShipChange);
  }, []);
  useEffect(() => {
    let active = true;
    setLanes(cachedLanes(id));
    void fetchLanes(id).then((next) => {
      if (active && next.length) setLanes(next);
    });
    return () => { active = false; };
  }, [id]);
  const world = getSeaWorld(id);
  const selectedShip = ships.find((ship) => ship.code === shipCode) ?? fleetCatalog.find((ship) => ship.code === shipCode) ?? ships[0] ?? fleetCatalog[0];
  const previewShips = selectedShip ? lanes.slice(0, 3).map((lane, index) => ({
    id: `store-preview-${index}`,
    src: resolveShipArtwork(art, selectedShip.id, "idle", selectedShip.hull),
    x: lane.dockX / 100,
    y: lane.dockY / 100,
    width: lane.size / 100,
    waterline: 0.86,
    visible: true,
  })) : [];
  return (
    <>
      <p className="store-section-note">بحر حي يتحرك مع سفينتك — اختر عالمك</p>
      <div className="sea-world-live"><SeaScene theme={world} ships={previewShips} style={{ aspectRatio: "16 / 10", width: "100%" }} /><span>{world.name} · {selectedShip?.name ?? "سفن القبطان"}</span></div>
      <ul className="store-grid store-worlds">
        {SEA_WORLDS.map((w) => (
          <li key={w.id}>
            <Button variant="ghost" onClick={() => { playSfx("click", 0.6); setId(w.id); saveSeaWorldId(w.id); if (playerId) void saveSeaWorldToAccount(playerId, w.id); }} className={w.id === id ? "store-product world-card selected" : "store-product world-card"}>
              <span className="world-preview"><img src={w.thumb} alt="" loading="lazy" /></span>
              <span className="product-copy"><strong>{w.name}</strong><small>{w.id === id ? "العالم الحالي" : "مجاني"}</small></span>
              {w.id === id && <Check className="product-check" />}
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
import { fleetCatalog, getEquippedShipCode, tripLabel } from "@/lib/fleetCatalog";
import { useLiveShips, type LiveShip } from "@/lib/shipOverrides";
import { ShipCard } from "@/components/ShipCard";
import { usePlayer } from "@/hooks/usePlayer";
import { equippedShipId, ownsShip } from "@/lib/economy";
import { fmt } from "@/lib/ships";
import { cachedLanes, defaultLanes, fetchLanes } from "@/lib/fleetLayout";
import { saveSeaWorldToAccount } from "@/lib/player";
import { GemIcon } from "@/components/GemIcon";

import { currentPhase, phaseLabel, themes } from "@/lib/themes";
import { playSfx } from "@/lib/sound";
import { useArtworkMap } from "@/lib/artwork";

type StoreTab = "ships" | "weapon" | "armor" | "crew" | "net" | "cooler" | "shine" | "gems" | "worlds" | "frames";

const sectionTitle: Record<StoreTab, string> = {
  ships: "السفن",
  weapon: "الأسلحة — تزيد ضرر ضرباتك في المحيط",
  armor: "الدروع — تقلل الضرر على سفنك",
  crew: "الطاقم — يتفعّل من زر الطاقم عند الضغط على السفينة",
  net: "شباك الصيد — صيد أكثر في كل رحلة",
  cooler: "المبرّدات — السمك يتعفن أبطأ",
  shine: "لمعة السفن — لمعة ذكية تتبع خامة سفينتك ويراها كل الزوار + صحة إضافية لسفنك",
  gems: "الجواهر — بدّل الذهب بجواهر",
  worlds: "الخلفيات",
  frames: "الإطارات الملكية",
};

export function GameStore({
  activeId: _activeId,
  onSelect: _onSelect,
  onClose,
  gold = 0,
  gems = 0,
  avatarUrl,
  avatarIndex = 0,
  playerId,
  onSpend,
}: {
  activeId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  gold?: number;
  gems?: number;
  avatarUrl?: string | null | undefined;
  avatarIndex?: number;
  playerId?: string | undefined;
  onSpend?: (kind: "gold" | "gems", amount: number) => boolean;
}) {
  const resolvedAvatarSrc = avatarUrl || CAPTAINS[Math.abs(avatarIndex) % CAPTAINS.length];
  const priceVersion = useLivePrices();
  const [tab, setTab] = useState<StoreTab>("ships");
  const [shipOpen, setShipOpen] = useState<LiveShip | null>(null);
  const { player } = usePlayer();
  const tabs = [
    { id: "ships" as const, label: "سفن", icon: ShipWheel },
    { id: "weapon" as const, label: "أسلحة", icon: Swords },
    { id: "armor" as const, label: "دروع", icon: Shield },
    { id: "crew" as const, label: "طاقم", icon: Users },
    { id: "net" as const, label: "شباك", icon: Fish },
    { id: "cooler" as const, label: "مبرّدات", icon: Snowflake },
    { id: "shine" as const, label: "لمعان", icon: Sparkles },
    { id: "gems" as const, label: "جواهر", icon: Gem },
    { id: "worlds" as const, label: "خلفيات", icon: Crown },
    { id: "frames" as const, label: "إطارات", icon: Frame },
  ];

  const art = useArtworkMap();
  const liveShips = useLiveShips();
  const gear = useGear(playerId ?? player?.id);
  const productItems = useMemo<StoreItem[]>(() => {
    if (tab === "ships" || tab === "worlds" || tab === "frames") return [];
    return itemsOf(tab as StoreCategory).filter((i) => !hiddenStoreItems.has(i.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, priceVersion]);

  const spend = (kind: "gold" | "gems", amount: number): boolean => {
    if (onSpend) return onSpend(kind, amount);
    return false;
  };

  return (
    <div className="game-modal" role="dialog" aria-modal="true" aria-label="المتجر البحري" onClick={onClose}>
      <section dir="rtl" className="store-shell store-v2" onClick={(event) => event.stopPropagation()}>
        <header className="store-head">
          <div className="min-w-0">
            <p className="store-kicker">ميناء التجارة الملكي</p>
            <h2>المتجر</h2>
          </div>
          <Button variant="ghost" size="icon" aria-label="إغلاق المتجر" onClick={onClose} className="store-close"><X /></Button>
        </header>
        <nav className="store-tabs" aria-label="أقسام المتجر">
          {tabs.map((item) => (
            <Button key={item.id} variant="ghost" onClick={() => { playSfx("click", 0.55); setTab(item.id); }} className={tab === item.id ? "store-tab store-tab-active" : "store-tab"}>
              <item.icon /> <span>{item.label}</span>
            </Button>
          ))}
        </nav>
        <p className="store-banner">{sectionTitle[tab]}</p>
        <div className="store-wallet"><span>🪙 {fmt(player?.coins ?? gold)}</span><span><GemIcon /> {fmt(player?.gems ?? gems)}</span></div>
        <div className="store-body">
          <div className="store-scroll">
            {tab === "worlds" && <SeaWorlds playerId={playerId} ships={liveShips} art={art} />}
            {tab === "frames" && (
              <FramesTab
                gold={gold}
                gems={gems}
                spend={spend}
                avatar={<img src={resolvedAvatarSrc} alt="" className="w-full h-full object-cover rounded-full" />}
              />
            )}
            {tab === "ships" && (
              <ul className="store-grid">
                {liveShips.map((s) => {
                  const owned = ownsShip(player, s.id);
                  const equipped = equippedShipId(player) === s.id;
                  return (
                    <li key={s.key}>
                      <Button variant="ghost" onClick={() => { playSfx("click", 0.5); setShipOpen(s); }} className="store-product item-card">
                        <span className="product-art"><img className="ship-full" src={resolveShipArtwork(art, s.id, "idle", s.photo)} alt="" loading="lazy" /></span>
                        <span className="product-copy">
                          <strong>{s.name}</strong>
                          <small>مستوى {s.data.tier} · {s.data.class_ar} · رحلة {tripLabel(s.tripSeconds)}</small>
                          <b className="store-ship-price">
                            {equipped ? <span style={{ color: "#38bdf8", fontWeight: 900 }}>مجهزة ⚓</span> : owned ? <span style={{ color: "#4ade80", fontWeight: 900 }}>مملوكة ✓</span> : (s.price ? `${fmt(s.price)} ${s.currency === "gem" ? "💎" : "🪙"}` : "مجانية")}
                          </b>
                        </span>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {productItems.length > 0 && (
              <ProductGrid
                key={tab}
                items={productItems}
                art={art}
                owned={gear.items}
                loadout={gear.loadout as Record<string, string>}
                picked={null}
              />
            )}
          </div>
          {productItems.length > 0 && <BuyBar key={`bar-${tab}`} items={productItems} art={art} owned={gear.items} loadout={gear.loadout as Record<string, string>} coins={player?.coins ?? gold} gems={player?.gems ?? gems} />}
          {shipOpen && (
            <ShipCard ship={shipOpen} gold={gold} gems={gems} onSpend={spend} onClose={() => setShipOpen(null)} />
          )}
        </div>
      </section>
    </div>
  );
}

/* اختيار المنتج مشترك بين الشبكة وشريط الشراء */
const PICK_EVENT = "tos:store-pick";
function usePicked(items: StoreItem[]) {
  const [pickedId, setPickedId] = useState(items[0]?.id ?? "");
  useEffect(() => {
    const on = (e: Event) => setPickedId((e as CustomEvent<string>).detail);
    window.addEventListener(PICK_EVENT, on);
    return () => window.removeEventListener(PICK_EVENT, on);
  }, []);
  return items.find((i) => i.id === pickedId) ?? items[0];
}

function itemSubtitle(item: StoreItem) {
  if (item.category === "crew") return `${ROLE_ICON[item.role] ?? ""} ${item.desc}${item.hours ? ` · ${item.hours} ساعة` : " · فوري"}`;
  return item.desc;
}

function ProductGrid({ items, art, owned, loadout }: { items: StoreItem[]; art: Record<string, string>; owned: Record<string, number>; loadout: Record<string, string>; picked: string | null }) {
  const picked = usePicked(items);
  return (
    <ul className="store-grid">
      {items.map((item) => {
        const have = owned[item.id] ?? 0;
        const active = isGear(item.category) && loadout[item.category] === item.id;
        return (
          <li key={item.id}>
            <Button
              variant="ghost"
              onClick={() => { playSfx("click", 0.5); window.dispatchEvent(new CustomEvent(PICK_EVENT, { detail: item.id })); }}
              className={item.id === picked?.id ? "store-product item-card selected" : "store-product item-card"}
            >
              {active ? <span className="store-owned-tag store-active-tag">نشط</span> : have > 0 ? <span className="store-owned-tag">{item.category === "crew" ? `×${have}` : "مملوك"}</span> : null}
              <span className="product-art"><StoreItemArt item={item} art={art} /></span>
              <span className="product-copy">
                <strong>{item.name}</strong>
                <small>{itemSubtitle(item)}</small>
                <b className="store-ship-price">{fmt(item.price)} {item.currency === "gem" ? <GemIcon /> : "🪙"}</b>
              </span>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

function BuyBar({ items, art, owned, loadout, coins, gems }: { items: StoreItem[]; art: Record<string, string>; owned: Record<string, number>; loadout: Record<string, string>; coins: number; gems: number }) {
  const picked = usePicked(items);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => setQty(1), [picked?.id]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), 2600); return () => window.clearTimeout(t); }, [toast]);
  if (!picked) return null;

  const stackable = picked.category === "crew" || picked.category === "gems";
  const have = owned[picked.id] ?? 0;
  const isOwnedGear = isGear(picked.category) && have > 0;
  const isActive = isGear(picked.category) && loadout[picked.category] === picked.id;
  const total = picked.price * (stackable ? qty : 1);
  const balance = picked.currency === "gem" ? gems : coins;
  const short = total > balance;

  const buy = async () => {
    if (busy) return;
    if (isOwnedGear) {
      if (isActive) return;
      setBusy(true);
      const r = await equipGear(picked.id);
      setBusy(false);
      setToast(r.ok ? `✓ ${picked.name} صار نشطًا` : r.error);
      return;
    }
    setBusy(true);
    const r = await buyStoreItem(picked.id, stackable ? qty : 1);
    setBusy(false);
    if (!r.ok) { setToast(r.error); playSfx("click", 0.3); return; }
    playSfx("click", 0.8);
    if (picked.category === "gems") setToast(`💎 +${fmt(r.data.gems)} جوهرة`);
    else if (picked.category === "crew") setToast(`✓ اشتريت ${qty} ${picked.name} — فعّله من زر الطاقم على السفينة`);
    else if (picked.category === "shine") setToast(`✨ ${picked.name} تعمل الآن على سفنك — بدّلها من مخزن العتاد`);
    else setToast(`✓ ${picked.name} في مخزن العتاد وصار نشطًا`);
  };

  const label = isActive ? "نشط ✓" : isOwnedGear ? "تفعيل" : short ? "رصيد غير كافٍ" : total === 0 ? "مجاني" : fmt(total);

  return (
    <footer className="buy-bar">
      {toast && <span className="store-toast" role="status">{toast}</span>}
      <span className="buy-art"><StoreItemArt item={picked} art={art} />{stackable && <small>x{qty}</small>}</span>
      <span className="buy-copy"><strong>{picked.name}</strong><small>{itemSubtitle(picked)}{have > 0 && picked.category === "crew" ? ` · عندك ${have}` : ""}</small></span>
      {stackable ? (
        <span className="buy-controls">
          <Button variant="ghost" size="icon" aria-label="إنقاص" onClick={() => setQty((n) => Math.max(1, n - 1))}><Minus /></Button>
          <b>{qty}</b>
          <Button variant="ghost" size="icon" aria-label="زيادة" onClick={() => setQty((n) => Math.min(99, n + 1))}><Plus /></Button>
        </span>
      ) : <span className="buy-controls">{isOwnedGear ? <Check /> : <Anchor />}</span>}
      <Button className="product-buy buy-confirm" disabled={busy || isActive || (!isOwnedGear && short)} onClick={() => void buy()}>
        {!isOwnedGear && <img src={picked.currency === "coin" ? "/__l5e/assets-v1/afe90962-2727-41b7-8733-7fd86bc63bf6/coin.png" : "/__l5e/assets-v1/a7998f4c-5c5e-48cc-8287-befdc38e3ba7/gem.png"} alt="" />}
        {busy ? "..." : label}
      </Button>
    </footer>
  );
}

// للتوافق مع أي ملف قديم يستورد هذا الاسم
export const STORE_CATEGORY_LABEL = CATEGORY_LABEL;
