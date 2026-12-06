import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

import { playSfx } from "@/lib/sound";

/** شرح طريقة اللعب — نافذة شرائح قصيرة بنفس أسلوب نوافذ اللعبة. */
const STEPS: { icon: string; title: string; body: string; tip?: string }[] = [
  { icon: "⚓", title: "أهلاً يا قبطان", body: "ابنِ أسطولك، اصطد كنوز البحر، قاتل القباطنة الآخرين، واصعد حتى تحكم البحار.", tip: "كل تقدّمك محفوظ في حسابك على أي جهاز." },
  { icon: "🎣", title: "الصيد والرحلات", body: "اضغط على سفينتك في البحر وأرسلها للصيد. كل رحلة تأخذ وقتاً، وعند رجوعها اجمع الصيد.", tip: "بِع السمك في السوق قبل أن يفسد — السمك الطازج أغلى." },
  { icon: "🛒", title: "المتجر وحوض السفن", body: "اشترِ سفناً أقوى من حوض السفن (11 مستوى حتى أساطير البحار)، ورقِّ سفينتك بالجواهر.", tip: "الأقوى دائماً في أول القائمة." },
  { icon: "🛡️", title: "الدروع والعتاد والطاقم", body: "جهّز درعاً يحمي سفينتك من الضربات، وعتاداً وطاقماً يرفعون قوتك ومدة صيدك.", tip: "الدرع الملكي يعكس جزءاً من الضرر على المهاجم." },
  { icon: "⚔️", title: "المعارك", body: "الطاقة تمتلئ تلقائياً. المس سفينة العدو للضربة السريعة، أو اختر بطاقة ثم المس الهدف — البطاقة تبقى مختارة فاضرب بسرعة.", tip: "آخر 30 ثانية الطاقة تتدفق بسرعة مضاعفة!" },
  { icon: "🌊", title: "محيطات القباطنة", body: "زُر محيط أي لاعب: هاجم سفنه، انهب صيده، أو ادعم صديقك وأصلح سفينته.", tip: "الدرع النشط يحمي أسطولك وأنت غائب." },
  { icon: "👑", title: "القبيلة وملك البحار", body: "انضم لقبيلة ودردش مع أعضائها، وشارك في بطولة ملك البحار للفوز بالتاج والجوائز.", tip: "المكافآت اليومية تنتظرك كل يوم — لا تفوّت السلسلة." },
];

export function HowToPlay({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const s = STEPS[i]!;
  const last = i === STEPS.length - 1;
  const go = (d: number) => { setI((v) => Math.max(0, Math.min(STEPS.length - 1, v + d))); playSfx("hover", 0.35); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowLeft") go(1); if (e.key === "ArrowRight") go(-1); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="daily-overlay gate-overlay htp-overlay" role="dialog" aria-modal="true" aria-label="كيف ألعب" dir="rtl" onClick={onClose}>
      <div className="daily-panel gate-panel htp-panel" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="tos-x htp-x" aria-label="إغلاق" onClick={onClose}><X className="h-4 w-4" /></button>
        <span className="daily-kicker">دليل القبطان · {i + 1}/{STEPS.length}</span>
        <div className="htp-slide" key={i}>
          <span className="htp-icon" aria-hidden="true">{s.icon}</span>
          <h2 className="daily-title">{s.title}</h2>
          <p className="htp-body">{s.body}</p>
          {s.tip && <p className="htp-tip">💡 {s.tip}</p>}
        </div>
        <div className="htp-dots" aria-hidden="true">{STEPS.map((_, k) => <button key={k} type="button" tabIndex={-1} className={k === i ? "on" : ""} onClick={() => setI(k)} />)}</div>
        <div className="htp-nav">
          <button type="button" className="htp-prev" disabled={i === 0} onClick={() => go(-1)}><ChevronRight className="h-4 w-4" /> السابق</button>
          {last
            ? <button type="button" className="tos-btn daily-claim htp-next" onClick={() => { playSfx("click", 0.7); onClose(); }}>فهمت، أبحر! ⚓</button>
            : <button type="button" className="tos-btn daily-claim htp-next" onClick={() => go(1)}>التالي <ChevronLeft className="h-4 w-4" /></button>}
        </div>
      </div>
    </div>
  );
}
