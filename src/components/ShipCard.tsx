import { Anchor, Clock, Fish, Shield, Swords, X, Check, ShoppingBag } from "lucide-react";
import { tripLabel, WEAPON_AR, type FleetShip } from "@/lib/fleetCatalog";
import { collectTrip, countdown, startTrip, useTrips, type Haul } from "@/lib/fishingTrips";
import { useEffect, useState } from "react";
import { playSfx } from "@/lib/sound";
import { useArtworkMap } from "@/lib/artwork";
import { resolveShipArtwork } from "@/lib/shipArtwork";
import { fmt } from "@/lib/ships";

const RARITY_CLASS: Record<string, string> = {
  "شائع": "r0",
  "غير شائع": "r1",
  "نادر": "r2",
  "ملحمي": "r3",
  "أسطوري": "r4",
};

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

/** Full details for one catalog ship + purchase button + fishing trip. */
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
  const [buyMsg, setBuyMsg] = useState<string | null>(null);

  const [owned, setOwned] = useState<boolean>(() => isShipOwned(ship.code, ship.id, ship.price));

  useEffect(() => {
    const check = () => setOwned(isShipOwned(ship.code, ship.id, ship.price));
    check();
    window.addEventListener("tos:ship-owned-changed", check);
    return () => window.removeEventListener("tos:ship-owned-changed", check);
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

  const isGem = ship.currency === "gem";
  const userBalance = isGem ? gems : gold;
  const canAfford = userBalance >= ship.price;

  const handleBuy = () => {
    if (owned) return;
    if (!canAfford) {
      playSfx("creak", 0.7);
      setBuyMsg(`رصيدك غير كافٍ! تحتاج إلى ${fmt(ship.price)} ${isGem ? "جوهرة" : "عملة ذهبية"}.`);
      return;
    }

    let success = true;
    if (onSpend && ship.price > 0) {
      success = onSpend(isGem ? "gems" : "gold", ship.price);
    }

    if (success) {
      saveShipOwnership(ship.code);
      saveShipOwnership(ship.id);
      setOwned(true);
      playSfx("click", 0.9);
      setBuyMsg("تهانينا! تم شراء السفينة بنجاح وأصبحت جاهزة للإبحار في أسطولك 🎉⚓");
    } else {
      setBuyMsg("تعذر إتمام عملية الشراء، يرجى المحاولة لاحقاً.");
    }
  };

  return (
    <div
      className="shipcard-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={ship.name}
      onClick={onClose}
    >
      <section dir="rtl" className="shipcard" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="shipcard-x" aria-label="إغلاق" onClick={onClose}>
          <X />
        </button>

        <div className="shipcard-photo">
          <img
            src={resolveShipArtwork(artwork, ship.id, "idle", ship.photo)}
            alt={ship.name}
          />
          <span className="shipcard-tier">مستوى {tier}</span>
        </div>

        <h3>{ship.name}</h3>
        {ship.description && <p className="shipcard-desc">{ship.description}</p>}

        {/* شارة التملك أو زر الشراء */}
        <div style={{ margin: "0.8rem 0", textAlign: "center" }}>
          {owned ? (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
                padding: "0.45rem 1.1rem",
                borderRadius: "14px",
                background: "linear-gradient(135deg, rgba(34,197,94,0.25), rgba(16,185,129,0.15))",
                border: "1.5px solid #22c55e",
                color: "#4ade80",
                fontWeight: 900,
                fontSize: "0.95rem",
              }}
            >
              <Check className="w-4 h-4 text-emerald-400" />
              <span>مملوكة في أسطولك البحري ✓</span>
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
                  background: canAfford
                    ? "linear-gradient(135deg, #ffd36e, #d5a344)"
                    : "linear-gradient(135deg, #4b5563, #374151)",
                  color: canAfford ? "#2d1b03" : "#9ca3af",
                  cursor: canAfford ? "pointer" : "not-allowed",
                  border: "1.5px solid rgba(255,215,0,0.6)",
                  boxShadow: canAfford ? "0 4px 16px rgba(246,194,75,0.3)" : "none",
                }}
                onClick={handleBuy}
              >
                <ShoppingBag className="w-4 h-4 inline-block ml-1" />
                شراء السفينة · {fmt(ship.price)} {isGem ? "💎 جوهرة" : "🪙 ذهب"}
              </button>
              <small style={{ color: canAfford ? "#94a3b8" : "#f87171", fontSize: "0.8rem" }}>
                رصيدك الحالي: {fmt(userBalance)} {isGem ? "جوهرة" : "ذهب"}
              </small>
            </div>
          )}
          {buyMsg && (
            <p
              style={{
                marginTop: "0.5rem",
                fontSize: "0.85rem",
                color: owned ? "#4ade80" : "#f87171",
                fontWeight: 800,
              }}
            >
              {buyMsg}
            </p>
          )}
        </div>

        <dl className="shipcard-stats">
          <div>
            <dt><Anchor />الفئة</dt>
            <dd>{classAr}</dd>
          </div>
          <div>
            <dt><Clock />رحلة الصيد</dt>
            <dd>{tripLabel(ship.tripSeconds || 120)}</dd>
          </div>
          <div>
            <dt><Swords />خانات السلاح</dt>
            <dd>{weaponSlots}</dd>
          </div>
          <div>
            <dt><Shield />أقصى درع</dt>
            <dd>{shieldMax || "—"}</dd>
          </div>
        </dl>

        {fishList.length > 0 && (
          <>
            <h4><Fish />السمك</h4>
            <ul className="shipcard-fish">
              {fishList.map((f: any, idx: number) => (
                <li key={f.name_ar || idx} className={RARITY_CLASS[f.rarity_ar] || "r0"}>
                  {f.name_ar}
                  <small>{f.rarity_ar}</small>
                </li>
              ))}
            </ul>
          </>
        )}

        <h4><Swords />الأسلحة المسموحة</h4>
        <p className="shipcard-weapons">
          {weaponsList.length
            ? weaponsList.map((w: string) => WEAPON_AR[w] ?? w).join(" · ")
            : "مدفع أساسي"}
        </p>

        <div className="shipcard-slots">
          {Array.from({ length: Math.max(1, weaponSlots) }, (_, i) => (
            <span key={`w${i}`} className="slot">
              <Swords /> خانة سلاح #{i + 1}
            </span>
          ))}
          {shieldMax > 0 && (
            <span className="slot">
              <Shield /> درع حماية ({shieldMax})
            </span>
          )}
        </div>

        {/* رحلات الصيد متاحة للسفن المملوكة */}
        {owned && (
          <div className="shipcard-trip">
            {haul ? (
              <p className="shipcard-haul">
                صيدك: {haul.map((h) => `${h.name_ar} ×${h.qty}`).join(" · ")}
              </p>
            ) : trip ? (
              left > 0 ? (
                <>
                  <div className="shipcard-bar">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                  <b>تعود السفينة بعد {countdown(left)}</b>
                </>
              ) : (
                <button
                  type="button"
                  className="tos-btn"
                  onClick={() => {
                    playSfx("click", 0.8);
                    setHaul(collectTrip(ship.code));
                  }}
                >
                  استلام السمك
                </button>
              )
            ) : (
              <button
                type="button"
                className="tos-btn"
                onClick={() => {
                  playSfx("click", 0.8);
                  startTrip(ship.code);
                }}
              >
                ابدأ رحلة صيد · {tripLabel(ship.tripSeconds || 120)}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
