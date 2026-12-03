import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

import { playSfx } from "@/lib/sound";
import { usePlayer } from "@/hooks/usePlayer";
import { canClaimDaily, claimDailyReward } from "@/lib/economy";
import coinIcon from "@/assets/dock2/coin.png";
import diamondIcon from "@/assets/dock2/diamond.png";

/** نفس جدول الخادم (claim_daily_reward) — لا تغيّر القيم هنا دون تغييرها في SQL. */
const DAYS = [
  { d: 1, icon: coinIcon, label: "5,000" },
  { d: 2, icon: coinIcon, label: "10,000" },
  { d: 3, icon: diamondIcon, label: "15" },
  { d: 4, icon: coinIcon, label: "25,000" },
  { d: 5, icon: diamondIcon, label: "40" },
  { d: 6, icon: diamondIcon, label: "60" },
  { d: 7, icon: diamondIcon, label: "50,000 + 150" },
];

/** مكافأة الدخول اليومي — تُفتح مرة يومياً، والجائزة لا تُضاف إلا بالضغط على «استلام». */
export function DailyReward() {
  const { player } = usePlayer();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const shownFor = useRef<string | null>(null);

  useEffect(() => {
    if (!player?.id || shownFor.current === player.id) return;
    shownFor.current = player.id;
    if (canClaimDaily(player)) setOpen(true);
  }, [player?.id, player?.daily_last]);

  if (!open || !player) return null;

  // اليوم الذي سيُستلم الآن: يكمل السلسلة إن كان آخر استلام أمس، وإلا يبدأ من 1.
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const prev = player.daily_streak ?? 0;
  const streak = canClaimDaily(player) ? (player.daily_last === yesterday && prev < 7 ? prev + 1 : 1) : Math.max(1, prev);

  const close = (v = 0.6) => { playSfx("click", v); setOpen(false); };
  const claim = async () => {
    if (busy) return;
    setBusy(true);
    playSfx("click", 0.9);
    const r = await claimDailyReward();
    setBusy(false);
    if (!r.ok) { setNote(r.error); return; }
    if (!r.data.claimed) { setNote("استلمت مكافأة اليوم مسبقاً"); return; }
    const parts = [r.data.coins ? `${r.data.coins.toLocaleString("en-US")} 🪙` : "", r.data.gems ? `${r.data.gems} 💎` : ""].filter(Boolean);
    setNote(`أُضيف لرصيدك: ${parts.join(" + ")}`);
    window.setTimeout(() => setOpen(false), 1400);
  };
  const big = DAYS[6]!;
  return (
    <div className="daily-overlay" role="dialog" aria-label="مكافأة الدخول اليومي" dir="rtl">
      <div className="daily-panel">
        <button type="button" aria-label="إغلاق" onClick={() => close()} className="tos-x"><X className="h-4 w-4" /></button>
        <header className="daily-head">
          <span className="daily-kicker">سجل الإبحار اليومي</span>
          <h2 className="daily-title">خزينة العرش</h2>
          <div className="daily-streak"><b>{streak}</b><span>/ 7 أيام متتالية</span></div>
        </header>
        <ol className="daily-track">
          {DAYS.slice(0, 6).map((r) => (
            <li key={r.d} className={`daily-cell ${r.d < streak ? "daily-cell-past" : ""} ${r.d === streak ? "daily-cell-now" : ""}`}>
              <small>{r.d}</small>
              <img src={r.icon} alt="" width={40} height={40} />
              <b>{r.label}</b>
            </li>
          ))}
        </ol>
        <div className={`daily-grand ${streak === 7 ? "daily-cell-now" : ""}`}>
          <img src={big.icon} alt="" width={56} height={56} />
          <div><small>اليوم السابع</small><b>{big.label}</b><span>أكمل الأسبوع لتفتحها</span></div>
        </div>
        {note && <p className="gate-note" role="status">{note}</p>}
        <button type="button" disabled={busy || !canClaimDaily(player)} onClick={() => void claim()} className="tos-btn daily-claim">
          {busy ? "..." : canClaimDaily(player) ? "استلام مكافأة اليوم" : "تم الاستلام ✓"}
        </button>
      </div>
    </div>
  );
}
