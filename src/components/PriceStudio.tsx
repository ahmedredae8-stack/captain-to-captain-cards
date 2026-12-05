/**
 * PriceStudio.tsx — تعديل أسعار كل منتجات المتجر والإطارات من لوحة الأدمن.
 * يكتب عبر دوال الخادم admin_set_store_item / admin_set_frame_price (ملف 0009) — الخادم يتحقق من صلاحية الأدمن.
 * أسعار السفن تُعدَّل من تبويب «حزم السفن» (ship_overrides.price).
 */
import { useMemo, useState } from "react";
import { Check, Coins, Gem, Loader2, Search } from "lucide-react";
import { STORE_ITEMS, type StoreItem } from "@/lib/storeCatalog";
import { LUXURY_THEMES, priceOf } from "@/lib/luxuryCosmetics";
import { hiddenStoreItems, refreshLivePrices, useLivePrices } from "@/lib/livePrices";
import { adminSetFramePrice, adminSetStoreItem } from "@/lib/economy";
import { StoreItemArt } from "@/components/StoreItemArt";
import { CosmeticFrame } from "@/components/CosmeticFrame";

const CATS: { id: StoreItem["category"] | "frames"; label: string }[] = [
  { id: "weapon", label: "أسلحة" }, { id: "armor", label: "دروع" }, { id: "crew", label: "طاقم" },
  { id: "net", label: "شباك" }, { id: "cooler", label: "مبردات" }, { id: "shine", label: "لمعة" },
  { id: "gems", label: "جواهر" }, { id: "frames", label: "إطارات" },
];

export function PriceStudio() {
  useLivePrices();
  const [cat, setCat] = useState<(typeof CATS)[number]["id"]>("weapon");
  const [q, setQ] = useState("");
  const items = useMemo(
    () => STORE_ITEMS.filter((i) => i.category === cat && (!q || i.name.includes(q) || i.id.includes(q))),
    [cat, q],
  );

  return (
    <section className="price-studio" dir="rtl">
      <p className="price-note">
        الأسعار تُحفظ في الخادم وتظهر لكل اللاعبين فورًا. أسعار السفن من تبويب «حزم السفن والمؤثرات».
      </p>
      <div className="price-tabs">
        {CATS.map((c) => (
          <button key={c.id} type="button" className={c.id === cat ? "on" : ""} onClick={() => setCat(c.id)}>{c.label}</button>
        ))}
      </div>
      {cat !== "frames" && (
        <label className="price-search"><Search className="h-4 w-4" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم" /></label>
      )}
      <div className="price-list">
        {cat === "frames"
          ? LUXURY_THEMES.map((t, i) => (i === 0 ? null : <FrameRow key={i} index={i} name={t.n} />))
          : items.map((item) => <ItemRow key={item.id} item={item} />)}
        {cat !== "frames" && items.length === 0 && <p className="price-note">لا منتجات.</p>}
      </div>
    </section>
  );
}

function ItemRow({ item }: { item: StoreItem }) {
  const [price, setPrice] = useState(String(item.price));
  const [currency, setCurrency] = useState<"coin" | "gem">(item.currency);
  const [hidden, setHidden] = useState(hiddenStoreItems.has(item.id));
  const [state, setState] = useState<"idle" | "saving" | "ok" | string>("idle");
  const dirty = Number(price) !== item.price || currency !== item.currency || hidden !== hiddenStoreItems.has(item.id);

  const save = async () => {
    const n = Math.round(Number(price));
    if (!Number.isFinite(n) || n < 0) return setState("سعر غير صالح");
    setState("saving");
    const r = await adminSetStoreItem({ id: item.id, price: n, currency, hidden });
    if (!r.ok) return setState(r.error);
    refreshLivePrices();
    setState("ok");
    window.setTimeout(() => setState("idle"), 1500);
  };

  return (
    <div className={`price-row${hidden ? " is-hidden" : ""}`}>
      <span className="price-art"><StoreItemArt item={item} art={{}} /></span>
      <div className="price-info"><strong>{item.name}</strong><small>{item.id} · قوة {item.power}</small></div>
      <input className="price-input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))} aria-label="السعر" />
      <button type="button" className="price-cur" onClick={() => setCurrency((c) => (c === "coin" ? "gem" : "coin"))} aria-label="العملة">
        {currency === "coin" ? <Coins className="h-4 w-4" /> : <Gem className="h-4 w-4" />}
      </button>
      <label className="price-hide"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> إخفاء</label>
      <button type="button" className="price-save" disabled={!dirty || state === "saving"} onClick={() => void save()}>
        {state === "saving" ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "ok" ? <Check className="h-4 w-4" /> : "حفظ"}
      </button>
      {state !== "idle" && state !== "saving" && state !== "ok" && <p className="price-err">{state}</p>}
    </div>
  );
}

function FrameRow({ index, name }: { index: number; name: string }) {
  const cur = priceOf(index);
  const [price, setPrice] = useState(String(cur.value));
  const [kind, setKind] = useState<"gold" | "gems">(cur.kind === "gems" ? "gems" : "gold");
  const [state, setState] = useState<"idle" | "saving" | "ok" | string>("idle");

  const save = async () => {
    const n = Math.round(Number(price));
    if (!Number.isFinite(n) || n < 0) return setState("سعر غير صالح");
    setState("saving");
    const r = await adminSetFramePrice(index, kind, n);
    if (!r.ok) return setState(r.error);
    refreshLivePrices();
    setState("ok");
    window.setTimeout(() => setState("idle"), 1500);
  };

  return (
    <div className="price-row">
      <span className="price-art"><CosmeticFrame themeIndex={index} size={52}><span /></CosmeticFrame></span>
      <div className="price-info"><strong>{name}</strong><small>إطار #{index}</small></div>
      <input className="price-input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))} aria-label="السعر" />
      <button type="button" className="price-cur" onClick={() => setKind((k) => (k === "gold" ? "gems" : "gold"))} aria-label="العملة">
        {kind === "gold" ? <Coins className="h-4 w-4" /> : <Gem className="h-4 w-4" />}
      </button>
      <span />
      <button type="button" className="price-save" disabled={state === "saving"} onClick={() => void save()}>
        {state === "saving" ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "ok" ? <Check className="h-4 w-4" /> : "حفظ"}
      </button>
      {state !== "idle" && state !== "saving" && state !== "ok" && <p className="price-err">{state}</p>}
    </div>
  );
}
