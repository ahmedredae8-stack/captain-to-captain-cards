import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Anchor, Coins, Fish as FishIcon, Minus, Plus, Snowflake, Timer, TrendingDown, TrendingUp } from "lucide-react";
import { CATCHES_UPDATED, FISH, RARITY_COLOR, ROT_HOURS, fishImgStyle, freshUntil, loadFishStock, loadInventory, priceCurve, rotsAt, type FishInfo } from "@/lib/catches";
import { fishMarketPrices, sellFish, walletOf, type FishPrices } from "@/lib/economy";
import { fleetCatalog } from "@/lib/fleetCatalog";
import { usePlayer } from "@/hooks/usePlayer";
import { fmt } from "@/lib/ships";
import { playSfx } from "@/lib/sound";
import "@/styles/polish-v4.css";
import "@/styles/fish-market-v12.css";

export const Route = createFileRoute("/fish-market")({
  head: () => ({
    meta: [
      { title: "سوق الصيادين | عرش البحار" },
      { name: "description", content: "بع صيدك الطازج بأسعار تتغير كل ساعة — السعر ينزل كلما تعفن السمك." },
      { property: "og:title", content: "سوق الصيادين | عرش البحار" },
      { property: "og:description", content: "بع صيدك الطازج بأسعار تتغير كل ساعة — السعر ينزل كلما تعفن السمك." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FishMarket,
});

/** ترتيب الأسماك بنفس ترتيب السفن في المتجر. */
const SHIP_ORDER = new Map(fleetCatalog.map((s, i) => [s.id, i]));
const orderOf = (f: FishInfo) => (f.shipId !== undefined ? SHIP_ORDER.get(f.shipId) ?? 900 + f.order : 2000 + f.order);

/** الخادم يرجع الطزاجة 0..100 — نحولها دائمًا إلى 0..1 */
const toRatio = (q: number | undefined) => (q === undefined ? 1 : q > 1 ? q / 100 : q);

/** مدة قصيرة مقروءة: 5س 12د / 14د / 40ث */
function span(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}س ${m}د`;
  if (m > 0) return `${m}د`;
  return `${s}ث`;
}

function freshTone(q: number) {
  if (q >= 0.999) return { cls: "fresh", label: "طازج" };
  if (q >= 0.5) return { cls: "warn", label: "بدأ يتعفن" };
  if (q > 0) return { cls: "bad", label: "يخرب" };
  return { cls: "dead", label: "فاسد" };
}

type Row = { qty: number; quality: number; oldest?: string };

/** سوق الصيادين: يعرض فقط ما اصطدته فعلاً، والسعر حسب الطزاجة. */
export function FishMarket() {
  const [stock, setStock] = useState<Record<string, Row> | null>(null);
  const [cooler, setCooler] = useState(0);
  const [rotten, setRotten] = useState(0);
  const [fishId, setFishId] = useState<string | null>(null);
  const [qty, setQty] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const { player } = usePlayer();
  const coins = walletOf(player).gold;
  const [prices, setPrices] = useState<FishPrices>({});

  const load = async () => {
    const [full, market] = await Promise.all([loadFishStock(), fishMarketPrices()]);
    const next: Record<string, Row> = {};
    if (full) {
      for (const [id, row] of Object.entries(full.stock)) if (row.qty > 0) next[id] = { qty: row.qty, quality: toRatio(row.quality), oldest: row.oldest };
      setCooler(full.cooler ?? 0);
      setRotten(full.rotten ?? 0);
    } else {
      const inv = await loadInventory();
      for (const [id, q] of Object.entries(inv)) if (q > 0) next[id] = { qty: q, quality: 1 };
    }
    setStock(next);
    setPrices(market.ok ? market.data : {});
  };

  useEffect(() => {
    let active = true;
    const run = () => { if (active) void load(); };
    run();
    const t = window.setInterval(run, 15000);
    const tick = window.setInterval(() => setClock(Date.now()), 1000);
    window.addEventListener(CATCHES_UPDATED, run);
    return () => { active = false; window.clearInterval(t); window.clearInterval(tick); window.removeEventListener(CATCHES_UPDATED, run); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const owned = useMemo(
    () => FISH.filter((f) => (stock?.[f.id]?.qty ?? 0) > 0).sort((a, b) => orderOf(a) - orderOf(b)),
    [stock],
  );
  const fish = owned.find((f) => f.id === fishId) ?? owned[0] ?? null;
  const row = fish ? stock?.[fish.id] : undefined;
  const have = row?.qty ?? 0;
  useEffect(() => setQty(have), [have, fish?.id]);
  useEffect(() => { if (!note) return; const t = window.setTimeout(() => setNote(null), 2800); return () => window.clearTimeout(t); }, [note]);

  const curve = useMemo(() => {
    if (!fish) return [];
    const market = prices[fish.id];
    if (market && market.history.length >= 2) return market.history.map((p) => p.price);
    return priceCurve(fish.price).map((p) => p.price);
  }, [fish?.id, prices]);

  const priceOf = (f: FishInfo) => prices[f.id]?.now ?? f.price;
  const totalValue = owned.reduce((sum, f) => sum + Math.round(priceOf(f) * (stock?.[f.id]?.qty ?? 0) * (stock?.[f.id]?.quality ?? 1)), 0);

  if (stock === null) {
    return <div dir="rtl" className="fm12"><p className="fm12-loading">جارٍ فتح صناديق الثلج…</p></div>;
  }

  if (!owned.length || !fish || !row) {
    return (
      <div dir="rtl" className="fm12">
        <MarketSign coins={coins} total={0} kinds={0} />
        <div className="fm12-empty">
          <span className="fm12-empty-icon"><FishIcon size={46} strokeWidth={1.4} /></span>
          <strong>صناديق الثلج فاضية</strong>
          <span>أرسل سفنك للصيد من أرصفة محيطك. كل سفينة ترجع بعدد ثابت حسب مستواها، واستلم صيدك بسرعة قبل ما يتعفن.</span>
          {rotten > 0 && <em>تخلّص السوق من {rotten} سمكة فاسدة</em>}
        </div>
      </div>
    );
  }

  const now = priceOf(fish);
  const prev = curve[curve.length - 2] ?? now;
  const up = now >= prev;
  const hi = Math.max(...curve, now);
  const lo = Math.min(...curve, now);
  const range = Math.max(0.1, hi - lo);
  const quality = row.quality;
  const unit = Math.max(0, Math.round(now * quality));
  const total = Math.round(now * quality * qty);
  const tone = freshTone(quality);
  const ship = fish.shipId !== undefined ? fleetCatalog.find((s) => s.id === fish.shipId) : undefined;
  const freshEnd = row.oldest ? freshUntil(row.oldest, cooler) : 0;
  const rotEnd = row.oldest ? rotsAt(row.oldest, cooler) : 0;
  const freshLeft = freshEnd - clock;
  const rotLeft = rotEnd - clock;

  const onSell = async () => {
    if (busy || qty <= 0 || qty > have) return;
    setBusy(true);
    const result = await sellFish(fish.id, qty);
    setBusy(false);
    if (!result.ok) { setNote(result.error); return; }
    playSfx("click", 0.9);
    setNote(`بعت ${qty} ${fish.name} مقابل ${fmt(result.data.gain)} ذهب`);
    window.dispatchEvent(new Event(CATCHES_UPDATED));
    void load();
  };

  return (
    <div dir="rtl" className="fm12">
      <MarketSign coins={coins} total={totalValue} kinds={owned.length} />

      <ul className="fm12-crates" aria-label="صناديق صيدك">
        {owned.map((f, i) => {
          const r = stock[f.id]!;
          const t = freshTone(r.quality);
          const sel = f.id === fish.id;
          return (
            <li key={f.id} style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
              <button type="button" className={sel ? "fm12-crate on" : "fm12-crate"} onClick={() => { playSfx("click", 0.5); setFishId(f.id); }}>
                <span className="fm12-ice" aria-hidden />
                <span className="fm12-count">×{r.qty.toLocaleString("ar")}</span>
                <span className={`fm12-dot ${t.cls}`} title={`${t.label} ${Math.round(r.quality * 100)}%`} />
                <span className="fm12-art"><img src={f.img} alt="" style={fishImgStyle(f)} /></span>
                <strong>{f.name}</strong>
                <small style={{ color: RARITY_COLOR[f.rarity] ?? "#cbd5e1" }}>{f.rarity}</small>
                <b>{fmt(Math.round(priceOf(f) * r.quality))} <Coins size={12} /></b>
              </button>
            </li>
          );
        })}
      </ul>

      <section className="fm12-board">
        <header className="fm12-board-head">
          <span className="fm12-board-art"><img src={fish.img} alt="" style={fishImgStyle(fish)} /></span>
          <div className="fm12-board-name">
            <h3>{fish.name}</h3>
            <p>{ship ? <><Anchor size={12} /> تصطادها {ship.name}</> : "سمكة قديمة"}</p>
          </div>
          <div className="fm12-chalk-price">
            <small>سعر الساعة</small>
            <b>{fmt(now)}</b>
            <span className={up ? "fm12-trend up" : "fm12-trend down"}>{up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{fmt(Math.abs(now - prev))}</span>
          </div>
        </header>

        <div className={`fm12-fresh ${tone.cls}`}>
          <div className="fm12-fresh-top">
            <span><Snowflake size={14} /> الطزاجة {Math.round(quality * 100)}% · {tone.label}</span>
            <span><Timer size={14} />{" "}
              {freshLeft > 0 ? <>يبدأ التعفن بعد <b>{span(freshLeft)}</b></>
                : rotLeft > 0 ? <>يفسد تمامًا بعد <b>{span(rotLeft)}</b></>
                : <>فسد — يُزال من المخزن</>}
            </span>
          </div>
          <div className="fm12-fresh-bar"><i style={{ width: `${Math.round(quality * 100)}%` }} /></div>
          <small>طازج 6 ساعات من امتلاء الشبكة{cooler > 0 ? ` (+${cooler}% بالمبرّد)` : ""} ثم ينزل السعر حتى يفسد عند {ROT_HOURS} ساعة.</small>
        </div>

        <div className="fm12-chart" aria-label="حركة السعر">
          {curve.map((p, i) => (
            <span key={i} className={i === curve.length - 1 ? "now" : ""} style={{ height: `${Math.max(8, Math.round(((p - lo) / range) * 100))}%` }} title={String(p)} />
          ))}
        </div>
        <div className="fm12-range"><span>أدنى {fmt(lo)}</span><span>سعر سمكتك الآن {fmt(unit)}</span><span>أعلى {fmt(hi)}</span></div>

        <div className="fm12-qty">
          <button type="button" aria-label="إنقاص" onClick={() => setQty((n) => Math.max(0, n - 1))}><Minus size={16} /></button>
          <input type="number" min={0} max={have} value={qty || ""} onChange={(e) => setQty(Math.min(have, Math.max(0, parseInt(e.target.value) || 0)))} aria-label="الكمية" />
          <button type="button" aria-label="زيادة" onClick={() => setQty((n) => Math.min(have, n + 1))}><Plus size={16} /></button>
          <button type="button" className="fm12-all" onClick={() => setQty(have)}>الكل ({have})</button>
        </div>

        {note && <p className="fm12-note" role="status">{note}</p>}
        <button type="button" className="tos-btn daily-claim fm12-sell" disabled={busy || qty <= 0 || qty > have} onClick={() => void onSell()}>
          {busy ? "..." : <>بيع مقابل {fmt(total)} <Coins size={16} /></>}
        </button>
        <p className="fm12-hint">السعر النهائي يُحسب على الخادم لكل دفعة حسب طزاجتها.</p>
      </section>
    </div>
  );
}

function MarketSign({ coins, total, kinds }: { coins: number; total: number; kinds: number }) {
  return (
    <header className="fm12-sign">
      <span className="fm12-rope l" aria-hidden />
      <span className="fm12-rope r" aria-hidden />
      <div className="fm12-plank">
        <span className="fm12-kicker">ميناء الصيادين</span>
        <h2>سوق السمك</h2>
      </div>
      <div className="fm12-stats">
        <span><small>رصيدك</small><b>{fmt(coins)} 🪙</b></span>
        <span><small>قيمة صيدك</small><b>{fmt(total)} 🪙</b></span>
        <span><small>الأنواع</small><b>{kinds}</b></span>
      </div>
    </header>
  );
}
