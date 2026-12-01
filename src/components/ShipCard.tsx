import { Anchor, Clock, Fish, Shield, Swords, X, Check, ShoppingBag, Sparkles } from "lucide-react";
import { tripLabel, WEAPON_AR, type FleetShip, fleetCatalog, getEquippedShipCode, setEquippedShipCode } from "@/lib/fleetCatalog";
import { collectTrip, countdown, startTrip, useTrips, type Haul } from "@/lib/fishingTrips";
import { useEffect, useState } from "react";
import { playSfx } from "@/lib/sound";
import { useArtworkMap } from "@/lib/artwork";
import { resolveShipArtwork } from "@/lib/shipArtwork";
import { fmt } from "@/lib/ships";

const OWNED_KEY = "c2c_owned_ships";

export function getOwnedShips(): string[] {
  try {
    const raw = localStorage.getItem(OWNED_KEY);
    if (!raw) return ["T01_01", "S01", "1"];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : ["T01_01", "S01", "1"];
  } catch {
    return ["T01_01", "S01", "1"];
  }
}

export function saveShipOwnership(codeOrId: string | number) {
  try {
    const list = getOwnedShips();
    const str = String(codeOrId);
    if (!list.includes(str)) {
      list.push(str);
      localStorage.setItem(OWNED_KEY, JSON.stringify(list));
      window.dispatchEvent(new CustomEvent("tos:ship-owned-changed", { detail: { id: str } }));
    }
  } catch {}
}

export function isShipOwned(code: string, id: number, price: number): boolean {
  if (price === 0) return true;
  const list = getOwnedShips();
  return list.includes(String(code)) || list.includes(String(id));
}

export function ShipCard({
  ship,
  onClose,
  gold = 0,
  gems = 0,
  onSpend,
}: {
  ship: FleetShip & { description?: string };
  onClose: () => void;
  gold?: number;
  gems?: number;
  onSpend?: (kind: "gold" | "gems", amount: number) => boolean;
}) {
  const d = ship.data || ({} as any);
  const { trips, now } = useTrips();
  const artwork = useArtworkMap();
  const [haul, setHaul] = useState<Haul[] | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [owned, setOwned] = useState<boolean>(() => isShipOwned(ship.code, ship.id, ship.price));
  const [isEquipped, setIsEquipped] = useState<boolean>(() => getEquippedShipCode() === ship.code);

  useEffect(() => {
    const check = () => {
      setOwned(isShipOwned(ship.code, ship.id, ship.price));
      setIsEquipped(getEquippedShipCode() === ship.code);
    };
    check();
    window.addEventListener("tos:ship-owned-changed", check);
    window.addEventListener("tos:active-ship-changed", check);
    return () => {
      window.removeEventListener("tos:ship-owned-changed", check);
      window.removeEventListener("tos:active-ship-changed", check);
    };
  }, [ship.code, ship.id, ship.price]);

  const trip = trips[ship.code];
  const left = trip ? trip.endsAt - now : 0;
  const pct = trip
    ? Math.min(100, ((now - trip.startedAt) / (trip.endsAt - trip.startedAt)) * 100)
    : 0;

  const fishList = Array.isArray(d?.fishing?.fish) ? d.fishing.fish : [];
  const weaponsList = Array.isArray(d?.weapons) ? d.weapons : [];
  const weaponSlots = typeof d?.weapon_slots === "number" ? d.weapon_slots : 1;
  const shieldMax = typeof d?.shield_max === "number" ? d.shield_max : 0;
  const tier = typeof d?.tier === "number" ? d.tier : 1;
  const classAr = d?.class_ar || "سفينة بحرية";

  const nextShip = ship.nextCode ? fleetCatalog.find((s) => s.code === ship.nextCode) : null;
  const nextOwned = nextShip ? isShipOwned(nextShip.code, nextShip.id, nextShip.price) : false;

  const canAffordBuy = gold >= ship.price;
  const canAffordUpgrade = gems >= (ship.upgradeGems || 5);

  const handleBuy = () => {
    if (owned) return;
    if (!canAffordBuy) {
      playSfx("hover", 0.7);
      setActionMsg(`رصيدك من الذهب غير كافٍ! تحتاج إلى ${fmt(ship.price)} عملة ذهبية.`);
      return;
    }

    let success = true;
    if (onSpend && ship.price > 0) {
      success = onSpend("gold", ship.price);
    }

    if (success) {
      saveShipOwnership(ship.code);
      saveShipOwnership(ship.id);
      setOwned(true);
      setEquippedShipCode(ship.code);
      setIsEquipped(true);
      playSfx("click", 0.9);
      setActionMsg("تهانينا! تم شراء السفينة بنجاح وتجهيزها في محيطك البحري 🎉⚓");
    } else {
      setActionMsg("تعذر إتمام عملية الشراء، يرجى المحاولة لاحقاً.");
    }
  };

  const handleEquip = () => {
    setEquippedShipCode(ship.code);
    setIsEquipped(true);
    playSfx("click", 0.8);
    setActionMsg("تم تجهيز السفينة لتطفو الآن في محيطك وبحرك الرئيسي 🌊⛵");
  };

  const handleUpgrade = () => {
    if (!nextShip) return;
    if (nextOwned) {
      setEquippedShipCode(nextShip.code);
      setActionMsg(`أنت تمتلك بالفعل ${nextShip.name}! تم تجهيزها في بحرك.`);
      return;
    }
    if (!canAffordUpgrade) {
      playSfx("hover", 0.7);
      setActionMsg(`رصيدك من الجواهر غير كافٍ! الترقية تحتاج إلى ${ship.upgradeGems} 💎 جوهرة.`);
      return;
    }

    let success = true;
    if (onSpend && ship.upgradeGems > 0) {
      success = onSpend("gems", ship.upgradeGems);
    }

    if (success) {
      saveShipOwnership(nextShip.code);
      saveShipOwnership(nextShip.id);
      setEquippedShipCode(nextShip.code);
      playSfx("click", 1.0);
      setActionMsg(`🚀 تم ترقية سفينتك بنجاح إلى "${nextShip.name}" وانتقالها لمحيطك!`);
    } else {
      setActionMsg("تعذر إتمام الترقية، يرجى المحاولة لاحقاً.");
    }
  };

  return (
    <div className="shipcard-overlay" role="dialog" aria-modal="true" aria-label={ship.name} onClick={onClose}>
      <section dir="rtl" className="shipcard" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="shipcard-x" aria-label="إغلاق" onClick={onClose}>
          <X />
        </button>

        <div className="shipcard-photo">
          <img src={resolveShipArtwork(artwork, ship.id, "idle", ship.photo)} alt={ship.name} />
          <span className="shipcard-tier">مستوى {tier}</span>
        </div>

        <h3>{ship.name}</h3>
        {ship.description && <p className="shipcard-desc">{ship.description}</p>}

        <div style={{ margin: "0.8rem 0", display: "grid", gap: "0.5rem" }}>
          {owned ? (
            <div style={{ display: "grid", gap: "0.4rem" }}>
              {isEquipped ? (
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.4rem",
                    padding: "0.5rem 1rem",
                    borderRadius: "12px",
                    background: "linear-gradient(135deg, rgba(34,197,94,0.25), rgba(16,185,129,0.15))",
                    border: "1.5px solid #22c55e",
                    color: "#4ade80",
                    fontWeight: 900,
                    fontSize: "0.9rem",
                  }}
                >
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>مجهزة وتطفو في محيطك الآن ✓</span>
                </div>
              ) : (
                <button
                  type="button"
                  className="tos-btn"
                  style={{
                    width: "100%",
                    padding: "0.6rem",
                    fontSize: "0.95rem",
                    fontWeight: 900,
                    background: "linear-gradient(135deg, #0284c7, #0369a1)",
                    color: "#fff",
                    border: "1.5px solid #38bdf8",
                  }}
                  onClick={handleEquip}
                >
                  <Anchor className="w-4 h-4 inline-block ml-1" />
                  تجهيز السفينة في محيطك البحري
                </button>
              )}

              {nextShip && (
                <button
                  type="button"
                  className="tos-btn"
                  style={{
                    width: "100%",
                    padding: "0.65rem",
                    fontSize: "0.95rem",
                    fontWeight: 900,
                    background: canAffordUpgrade
                      ? "linear-gradient(135deg, #9333ea, #7e22ce)"
                      : "linear-gradient(135deg, #4b5563, #374151)",
                    color: "#fff",
                    border: "1.5px solid #c084fc",
                    boxShadow: canAffordUpgrade ? "0 4px 14px rgba(168,85,247,0.3)" : "none",
                    cursor: canAffordUpgrade ? "pointer" : "not-allowed",
                  }}
                  onClick={handleUpgrade}
                >
                  <Sparkles className="w-4 h-4 inline-block ml-1 text-amber-300" />
                  {nextOwned ? `الانتقال إلى ${nextShip.name}` : `ترقية إلى ${nextShip.name} · ${ship.upgradeGems} 💎`}
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: "grid", gap: "0.4rem" }}>
              <button
                type="button"
                className="tos-btn"
                style={{
                  width: "100%",
                  padding: "0.75rem",
                  fontSize: "1rem",
                  fontWeight: 900,
                  background: canAffordBuy
                    ? "linear-gradient(135deg, #ffd36e, #d5a344)"
                    : "linear-gradient(135deg, #4b5563, #374151)",
                  color: canAffordBuy ? "#2d1b03" : "#9ca3af",
                  cursor: canAffordBuy ? "pointer" : "not-allowed",
                  border: "1.5px solid rgba(255,215,0,0.6)",
                  boxShadow: canAffordBuy ? "0 4px 16px rgba(246,194,75,0.3)" : "none",
                }}
                onClick={handleBuy}
              >
                <ShoppingBag className="w-4 h-4 inline-block ml-1" />
                شراء السفينة · {fmt(ship.price)} 🪙 ذهب
              </button>
              <small style={{ color: canAffordBuy ? "#94a3b8" : "#f87171", fontSize: "0.8rem", textAlign: "center" }}>
                رصيدك من الذهب: {fmt(gold)} 🪙
              </small>
            </div>
          )}

          {actionMsg && (
            <p style={{ marginTop: "0.3rem", fontSize: "0.85rem", color: "#ffd77a", fontWeight: 800, textAlign: "center" }}>
              {actionMsg}
            </p>
          )}
        </div>

        <dl className="shipcard-stats">
          <div><dt><Anchor />الفئة</dt><dd>{classAr}</dd></div>
          <div><dt><Clock />رحلة الصيد</dt><dd>{tripLabel(ship.tripSeconds || 120)}</dd></div>
          <div><dt><Swords />خانات السلاح</dt><dd>{weaponSlots}</dd></div>
          <div><dt><Shield />أقصى درع</dt><dd>{shieldMax || "—"}</dd></div>
        </dl>

        {fishList.length > 0 && (
          <div style={{ margin: "0.6rem 0", background: "rgba(10,20,35,0.6)", padding: "8px 12px", borderRadius: "10px", border: "1px solid rgba(255,215,122,0.2)" }}>
            <h4 style={{ margin: "0 0 6px 0", fontSize: "0.9rem", color: "#ffd77a", display: "flex", alignItems: "center", gap: 6 }}>
              <Fish className="w-4 h-4" /> صيد السفينة المتخصص (نوع سمك واحد)
            </h4>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 800, color: "#f1f5f9", fontSize: "1rem" }}>
                🐟 {fishList[0].name_ar}
              </span>
              <span style={{ padding: "2px 8px", borderRadius: "6px", fontSize: "0.8rem", fontWeight: 700, background: "rgba(212,162,74,0.2)", color: "#ffd77a", border: "1px solid rgba(212,162,74,0.4)" }}>
                {fishList[0].rarity_ar}
              </span>
            </div>
          </div>
        )}

        <h4><Swords />الأسلحة المسموحة</h4>
        <p className="shipcard-weapons">
          {weaponsList.length ? weaponsList.map((w: string) => WEAPON_AR[w] ?? w).join(" · ") : "مدفع أساسي"}
        </p>

        <div className="shipcard-slots">
          {Array.from({ length: Math.max(1, weaponSlots) }, (_, i) => (
            <span key={`w${i}`} className="slot"><Swords /> خانة سلاح #{i + 1}</span>
          ))}
          {shieldMax > 0 && <span className="slot"><Shield /> درع حماية ({shieldMax})</span>}
        </div>

        {owned && (
          <div className="shipcard-trip">
            {haul ? (
              <p className="shipcard-haul">صيدك: {haul.map((h) => `${h.name_ar} ×${h.qty}`).join(" · ")}</p>
            ) : trip ? (
              left > 0 ? (
                <>
                  <div className="shipcard-bar"><i style={{ width: `${pct}%` }} /></div>
                  <b>تعود السفينة بعد {countdown(left)}</b>
                </>
              ) : (
                <button type="button" className="tos-btn" onClick={() => { playSfx("click", 0.8); setHaul(collectTrip(ship.code)); }}>
                  استلام السمك
                </button>
              )
            ) : (
              <button type="button" className="tos-btn" onClick={() => { playSfx("click", 0.8); startTrip(ship.code); }}>
                ابدأ رحلة صيد · {tripLabel(ship.tripSeconds || 120)}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
