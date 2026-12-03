import { useCallback, useEffect, useState } from "react";
import { Check, X } from "lucide-react";

import { QUESTS, isDone, loadQuests, type QuestState } from "@/lib/quests";
import { claimQuest } from "@/lib/economy";
import { usePlayer } from "@/hooks/usePlayer";
import { playSfx } from "@/lib/sound";
import diamondIcon from "@/assets/dock2/diamond.png";

/** المهام اليومية — التقدم والجوائز من الخادم، والجواهر تدخل نفس محفظة الهيدر. */
export function QuestBoard({ onClose }: { onClose?: () => void }) {
  const { player } = usePlayer();
  const [state, setState] = useState<QuestState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const reload = useCallback(() => { void loadQuests(player?.id).then(setState); }, [player?.id]);
  useEffect(() => { reload(); }, [reload]);

  if (!state) return null;
  const doneCount = QUESTS.filter((q) => state.claimed.includes(q.id)).length;

  const take = async (id: string) => {
    if (busy) return;
    setBusy(id);
    playSfx("click", 0.8);
    const r = await claimQuest(id);
    setBusy(null);
    setNote(r.ok ? (r.data > 0 ? `+${r.data} 💎 أُضيفت لرصيدك` : "تم استلامها مسبقاً") : r.error);
    reload();
  };

  return (
    <div className="daily-panel quest-panel" dir="rtl">
      {onClose && <button type="button" aria-label="إغلاق" onClick={() => { playSfx("click", 0.6); onClose(); }} className="tos-x"><X className="h-4 w-4" /></button>}
      <header className="daily-head">
        <span className="daily-kicker">أوامر الأميرال اليومية</span>
        <h2 className="daily-title">لوح المهام</h2>
        <div className="daily-streak"><b>{doneCount}</b><span>/ {QUESTS.length} مهام مستلمة</span></div>
      </header>
      <ul className="quest2-list">
        {QUESTS.map((q) => {
          const done = isDone(state, q);
          const taken = state.claimed.includes(q.id);
          const have = Math.min(q.goal, state.progress[q.id] ?? 0);
          const pct = Math.round((have / q.goal) * 100);
          return (
            <li key={q.id} className={`quest2 ${done && !taken ? "quest2-ready" : ""} ${taken ? "quest2-taken" : ""}`}>
              <span className="quest2-icon"><img src={q.icon} alt="" /></span>
              <div className="quest2-copy">
                <b>{q.title}</b>
                <small>{q.hint}</small>
                <div className="quest2-bar"><span style={{ width: `${pct}%` }} /></div>
                <em>{have} / {q.goal}</em>
              </div>
              <button type="button" disabled={!done || taken || busy !== null} className="quest2-claim" onClick={() => void take(q.id)}>
                {taken ? <Check className="h-4 w-4" /> : <img src={diamondIcon} alt="" />}
                <span>{taken ? "تم" : busy === q.id ? "..." : q.gems}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="gate-note">{note || "المهام تتجدد كل يوم، والجوائز تُضاف إلى جواهرك مباشرة."}</p>
    </div>
  );
}
