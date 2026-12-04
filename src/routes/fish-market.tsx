import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Anchor, Coins, Fish as FishIcon, Minus, Plus, TrendingDown, TrendingUp } from "lucide-react";
import { CATCHES_UPDATED, FISH, RARITY_COLOR, fishImgStyle, loadFishStock, loadInventory, priceCurve, type FishInfo } from "@/lib/catches";
import { fishMarketPrices, sellFish, walletOf, type FishPrices } from "@/lib/economy";
import { fleetCatalog } from "@/lib/fleetCatalog";
import { usePlayer } from "@/hooks/usePlayer";
import { fmt } from "@/lib/ships";
import { playSfx } from "@/lib/sound";
import "@/styles/polish-v4.css";

export const Route = createFileRoute("/fish-market")({
  head: () => ({
    meta: [
      { title: "سوق الأسماك والبورصة البحرية | Broadside" },
      { name: "description", content: "بع صيدك الحقيقي بأسعار متغيرة بحسب العرض والطلب." },
      { property: "og:title", content: "سوق الأسماك والبورصة البحرية | Broadside" },
      { property: "og:description", content: "بع صيدك الحقيقي بأسعار متغيرة بحسب العرض والطلب." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FishMarket,
});

/** ترتيب الأسماك بنفس ترتيب السفن في المتجر (السفينة 1 بكل المستويات ثم السفينة 2...). */
const SHIP_ORDER = new Map(fleetCatalog.map((s, i) => [s.id, i]));
const orderOf = (f: FishInfo) => (f.shipId !== undefined ? SHIP_ORDER.get(f.shipId) ?? 900 + f.order : 2000 + f.order);

/** سوق السمك: يعرض فقط ما اصطدته فعلاً — لا أسماك وهمية ولا أسماك لا تملكها. */
export function FishMarket() {
  const [stock, setStock] = useState<Record<string, number> | null>(null);
  const [fresh, setFresh] = useState<Record<string, number>>({});
  const [fishId, setFishId] = useState<string | null>(null);
  const [qty, setQty] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const { player } = usePlayer();
  const coins = walletOf(player).gold;
  const [prices, setPrices] = useState<FishPrices>({});

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [full, market] = await Promise.all([loadFishStock(), fishMarketPrices()]);
      let inv: Record<string, number> = {};
      const quality: Record<string, number> = {};
      if (full) {
        for (const [id, row] of Object.entries(full.stock)) { if (row.qty > 0) { inv[id] = row.qty; quality[id] = row.quality; } }
      } else {
        inv = await loadInventory();
      }
      if (!active) return;
      setStock(inv);
      setFresh(quality);
      setPrices(market.ok ? market.data : {});
    };
    const onUpdated = () => void load();
    void load();
    const t = window.setInterval(() => void load(), 15000);
    window.addEventListener(CATCHES_UPDATED, onUpdated);
    return () => { active = false; window.clearInterval(t); window.removeEventListener(CATCHES_UPDATED, onUpdated); };
  }, []);

  // الأسماك المملوكة فقط، مرتبة بترتيب السفن
  const owned = useMemo(
    () => FISH.filter((f) => (stock?.[f.id] ?? 0) > 0).sort((a, b) => orderOf(a) - orderOf(b)),
    [stock],
  );
  const fish = owned.find((f) => f.id === fishId) ?? owned[0] ?? null;
  const have = fish ? stock?.[fish.id] ?? 0 : 0;
  useEffect(() => setQty(have), [have, fish?.id]);
  useEffect(() => { if (!note) return; const t = window.setTimeout(() => setNote(null), 2600); return () => window.clearTimeout(t); }, [note]);

  const curve = useMemo(() => {
    if (!fish) return [];
    const market = prices[fish.id];
    if (market && market.history.length >= 2) return market.history.map((p) => p.price);
    return priceCurve(fish.price).map((p) => p.price);
  }, [fish?.id, prices]);

  const totalValue = owned.reduce((sum, f) => sum + Math.round((prices[f.id]?.now ?? f.price) * (stock?.[f.id] ?? 0)), 0);

  if (stock === null) {
    return <div dir="rtl" className="fm"><p className="fm-loading">جارٍ فتح مخزن الصيد…</p></div>;
  }

  if (!owned.length || !fish) {
    return (
      <div dir="rtl" className="fm">
        <FmHeader coins={coins} total={0} kinds={0} />
        <div className="fm-empty">
          <span className="fm-empty-icon"><FishIcon size={46} strokeWidth={1.4} /></span>
          <strong>مخزن الصيد فارغ</strong>
          <span>أرسل سفنك للصيد من أرصفة محيطك، وكل سمكة تصطادها تظهر هنا لتبيعها بسعر الساعة.</span>
        </div>
      </div>
    );
  }

  const now = prices[fish.id]?.now ?? curve[curve.length - 1] ?? fish.price;
  const prev = curve[curve.length - 2] ?? now;
  const up = now >= prev;
  const hi = Math.max(...curve, now);
  const lo = Math.min(...curve, now);
  const span = Math.max(0.1, hi - lo);
  const total = Math.round(now * qty);
  const quality = fresh[fish.id];
  const ship = fish.shipId !== undefined ? fleetCatalog.find((s) => s.id === fish.shipId) : undefined;

  const onSell = async () => {
    if (busy || qty <= 0 || qty > have) return;
    setBusy(true);
    const result = await sellFish(fish.id, qty);
    setBusy(false);
    if (!result.ok) { setNote(result.error); return; }
    playSfx("click", 0.9);
    setNote(`بعت ${qty} ${fish.name} مقابل ${fmt(result.data.gain)} ذهب`);
    window.dispatchEvent(new Event(CATCHES_UPDATED));
    const inv = await loadInventory();
    setStock(inv);
  };

  return (
    <div dir="rtl" className="fm">
      <FmHeader coins={coins} total={totalValue} kinds={owned.length} />

      <ul className="fm-grid" aria-label="صيدك">
        {owned.map((f, i) => {
          const count = stock[f.id] ?? 0;
          const price = prices[f.id]?.now ?? f.price;
          const sel = f.id === fish.id;
          return (
            <li key={f.id} style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
              <button type="button" className={sel ? "fm-card on" : "fm-card"} onClick={() => { playSfx("click", 0.5); setFishId(f.id); }}>
                <span className="fm-count">×{count.toLocaleString("ar")}</span>
                <span className="fm-art"><img src={f.img} alt="" style={fishImgStyle(f)} /></span>
                <strong>{f.name}</strong>
                <small style={{ color: RARITY_COLOR[f.rarity] ?? "#cbd5e1" }}>{f.rarity}</small>
                <b>{fmt(price)} <Coins size={12} /></b>
              </button>
            </li>
          );
        })}
      </ul>

      <section className="fm-desk">
        <header className="fm-desk-head">
          <span className="fm-desk-art"><img src={fish.img} alt="" style={fishImgStyle(fish)} /></span>
          <div>
            <h3>{fish.name}</h3>
            <p>{ship ? <><Anchor size={12} /> تصطادها {ship.name}</> : "سمكة قديمة"}{quality !== undefined ? ` · الطزاجة ${Math.round(quality * 100)}%` : ""}</p>
          </div>
          <div className="fm-price">
            <small>سعر الساعة</small>
            <b>{fmt(now)}</b>
            <span className={up ? "fm-trend up" : "fm-trend down"}>{up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{Math.abs(now - prev)}</span>
          </div>
        </header>

        <div className="fm-chart" aria-label="حركة السعر">
          {curve.map((p, i) => (
            <span key={i} className={i === curve.length - 1 ? "now" : ""} style={{ height: `${Math.max(8, Math.round(((p - lo) / span) * 100))}%` }} title={String(p)} />
          ))}
        </div>
        <div className="fm-range"><span>أدنى {fmt(lo)}</span><span>أعلى {fmt(hi)}</span></div>

        <div className="fm-qty">
          <button type="button" aria-label="إنقاص" onClick={() => setQty((n) => Math.max(0, n - 1))}><Minus size={16} /></button>
          <input type="number" min={0} max={have} value={qty || ""} onChange={(e) => setQty(Math.min(have, Math.max(0, parseInt(e.target.value) || 0)))} aria-label="الكمية" />
          <button type="button" aria-label="زيادة" onClick={() => setQty((n) => Math.min(have, n + 1))}><Plus size={16} /></button>
          <button type="button" className="fm-all" onClick={() => setQty(have)}>الكل ({have})</button>
        </div>

        {note && <p className="fm-note" role="status">{note}</p>}
        <button type="button" className="tos-btn daily-claim fm-sell" disabled={busy || qty <= 0 || qty > have} onClick={() => void onSell()}>
          {busy ? "..." : <>بيع مقابل {fmt(total)} <Coins size={16} /></>}
        </button>
      </section>
    </div>
  );
}

function FmHeader({ coins, total, kinds }: { coins: number; total: number; kinds: number }) {
  return (
    <header className="fm-head">
      <div className="fm-title">
        <span className="daily-kicker">بورصة الميناء الملكي</span>
        <h2 className="daily-title">سوق السمك</h2>
      </div>
      <div className="fm-stats">
        <span><small>رصيدك</small><b>{fmt(coins)} 🪙</b></span>
        <span><small>قيمة صيدك</small><b>{fmt(total)} 🪙</b></span>
        <span><small>الأنواع</small><b>{kinds}</b></span>
      </div>
    </header>
  );
}
