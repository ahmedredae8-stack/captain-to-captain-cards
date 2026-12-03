import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Coins, Fish as FishIcon, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CATCHES_UPDATED, getCatches, sellCatch } from "@/lib/fishingCatch";
import { FISH, getMarketPrices, priceCurve, type FishPriceMap } from "@/lib/fishPrices";
import { walletOf } from "@/lib/economy";
import { usePlayer } from "@/hooks/usePlayer";
import { fmt } from "@/lib/ships";
import { playSfx } from "@/lib/sound";

function getFirstFish() {
  const firstFish = FISH[0];
  if (!firstFish) throw new Error("سوق السمك يحتاج نوع سمك واحدًا على الأقل.");
  return firstFish;
}

const FIRST_FISH = getFirstFish();

export const Route = createFileRoute("/fish-market")({
  head: () => ({
    meta: [
      { title: "سوق الأسماك والبورصة البحرية | Broadside" },
      { name: "description", content: "تداول صيدك بأسعار متغيرة بحسب العرض والطلب." },
      { property: "og:title", content: "سوق الأسماك والبورصة البحرية | Broadside" },
      { property: "og:description", content: "تداول صيدك بأسعار متغيرة بحسب العرض والطلب." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FishMarket,
});

export function FishMarket() {
  const [stock, setStock] = useState<Record<string, number> | null>(null);
  const [fishId, setFishId] = useState<string>(FIRST_FISH.id);
  const [qty, setQty] = useState(0);
  const { player } = usePlayer();
  const coins = walletOf(player).gold;

  const [prices, setPrices] = useState<FishPriceMap>({});
  useEffect(() => {
    const load = () => { setStock(getCatches()); setPrices(getMarketPrices()); };
    load();
    const t = window.setInterval(load, 15000);
    window.addEventListener(CATCHES_UPDATED, load);
    return () => { window.clearInterval(t); window.removeEventListener(CATCHES_UPDATED, load); };
  }, []);

  const fish = FISH.find((f) => f.id === fishId) ?? FIRST_FISH;
  const have = stock?.[fish.id] ?? 0;
  useEffect(() => setQty(have), [have, fish.id]);

  const curve = useMemo(() => {
    const p = prices[fish.id];
    if (p && p.history && p.history.length >= 2) {
      return p.history.map((price, idx) => ({ t: idx, price }));
    }
    return priceCurve(fish.price);
  }, [fish.id, prices]);
  const now = curve[curve.length - 1]?.price ?? fish.price;
  const hi = Math.max(...curve.map((p) => p.price));
  const lo = Math.min(...curve.map((p) => p.price));
  const span = Math.max(0.1, hi - lo);

  const prev = curve[curve.length - 2]?.price ?? now;
  const up = now >= prev;
  const total = Math.round(now * qty);

  const onSell = () => {
    if (qty <= 0 || qty > have) return;
    const earned = sellCatch(fish.id, qty, now);
    if (earned > 0) {
      playSfx("buy");
      setStock(getCatches());
      setQty(0);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-sky-950 text-white p-4 pb-20">
      <div className="max-w-4xl mx-auto space-y-4">
        <header className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <Link to="/" className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300">
              <ArrowRight size={20} />
            </Link>
            <div>
              <h1 className="text-xl font-black flex items-center gap-2">
                <FishIcon className="text-cyan-400" size={22} /> سوق الأسماك والبورصة
              </h1>
              <p className="text-xs text-slate-400">تتغير الأسعار كل دورة بحسب العرض والطلب في الأسطول</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-300 font-bold text-sm">
            <Coins size={16} /> {fmt(coins)} ذهب
          </div>
        </header>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {FISH.map((f) => {
            const count = stock?.[f.id] ?? 0;
            const curPrice = prices[f.id]?.price ?? f.price;
            const sel = f.id === fish.id;
            return (
              <button
                key={f.id}
                onClick={() => setFishId(f.id)}
                className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between ${
                  sel
                    ? "border-cyan-400 bg-cyan-950/40 shadow-lg shadow-cyan-500/20"
                    : "border-white/10 bg-white/5 hover:bg-white/10"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-2xl">{f.emoji}</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${count > 0 ? "bg-emerald-500/20 text-emerald-300" : "bg-white/5 text-slate-400"}`}>
                    {count} لديك
                  </span>
                </div>
                <div className="mt-2">
                  <div className="font-bold text-sm text-white">{f.name}</div>
                  <div className="text-xs text-amber-300 font-mono mt-0.5">{curPrice} ذهب</div>
                </div>
              </button>
            );
          })}
        </div>

        <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-4 backdrop-blur-md space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">السعر اللحظي للوحدة</div>
              <div className="text-2xl font-black text-amber-300 font-mono flex items-center gap-2">
                {now} ذهب
                <span className={`text-xs px-2 py-0.5 rounded-full flex items-center gap-1 ${up ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"}`}>
                  {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  {Math.abs(now - prev)}
                </span>
              </div>
            </div>
            <div className="text-left text-xs text-slate-400">
              <div>أعلى: <span className="text-white font-mono">{hi}</span></div>
              <div>أدنى: <span className="text-white font-mono">{lo}</span></div>
            </div>
          </div>

          <div className="h-32 w-full flex items-end gap-1.5 pt-4 border-b border-white/10">
            {curve.map((pt, i) => {
              const h = Math.max(8, Math.round(((pt.price - lo) / span) * 100));
              const isLast = i === curve.length - 1;
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end group relative">
                  <div
                    style={{ height: `${h}%` }}
                    className={`w-full rounded-t transition-all ${
                      isLast ? "bg-cyan-400 shadow-lg shadow-cyan-400/50" : "bg-slate-700 group-hover:bg-slate-500"
                    }`}
                  />
                  <div className="opacity-0 group-hover:opacity-100 absolute -top-6 bg-black/90 text-[10px] px-1.5 py-0.5 rounded border border-white/20 font-mono pointer-events-none z-10">
                    {pt.price}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-300">الكمية المراد بيعها (المتاح: {have}):</span>
              <button onClick={() => setQty(have)} className="text-xs text-cyan-400 hover:underline">
                بيع الكل
              </button>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                max={have}
                value={qty || ""}
                onChange={(e) => setQty(Math.min(have, Math.max(0, parseInt(e.target.value) || 0)))}
                className="bg-black/40 border-white/10 text-white font-mono text-center"
              />
              <Button
                disabled={qty <= 0 || qty > have}
                onClick={onSell}
                className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black"
              >
                بيع مقابل {fmt(total)} ذهب
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
