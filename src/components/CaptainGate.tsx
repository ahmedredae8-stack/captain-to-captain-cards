import "@/styles/v11.css";
import { useEffect, useRef, useState } from "react";
import { Anchor, BookOpen, Camera, Loader2, Lock, Mail, ShieldCheck, User } from "lucide-react";

import { HowToPlay } from "@/components/HowToPlay";
import {
  captainForSession, createCaptainForSession, isEmail, mountGoogleButton, sendPasswordReset,
  signInCaptain, signInWithGoogleRedirect, signUpCaptain, signUpWithEmail, signOutCaptain,
} from "@/lib/auth";
import { CAPTAINS } from "@/lib/art";
import { saveAvatarUrl, type Player } from "@/lib/player";
import { playSfx } from "@/lib/sound";

type Mode = "login" | "signup" | "finish" | "check";
type Via = "name" | "email";

/** Shrinks a device photo to a small square portrait (data URL). */
async function toPortrait(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 256, 256);
  return c.toDataURL("image/jpeg", 0.82);
}

/** اسم مقترح من حساب جوجل/البريد: حروف وأرقام فقط، 3–16 حرفًا. */
const suggestName = (v: unknown) => {
  const s = typeof v === "string" ? v.replace(/[^\p{L}\p{N}_ ]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16) : "";
  return s.length >= 3 ? s : "";
};

/** بوابة القبطان: دخول بالاسم أو البريد أو جوجل، وإنشاء حساب، وزر «كيف ألعب». */
export function CaptainGate({ onReady }: { onReady: (p: Player) => void }) {
  return (
    <div className="daily-overlay gate-overlay" role="dialog" aria-modal="true" aria-label="دخول القبطان" dir="rtl">
      <AuthPanel onReady={onReady} />
    </div>
  );
}

export function AuthPanel({ onReady }: { onReady: (p: Player) => void }) {
  const [mode, setMode] = useState<Mode>("login");
  const [via, setVia] = useState<Via>("name");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [avatar, setAvatar] = useState(0);
  const [custom, setCustom] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [howto, setHowto] = useState(false);
  const [googleFallback, setGoogleFallback] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const googleRef = useRef<HTMLDivElement>(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;

  const finishWith = async (p: Player) => {
    let player = p;
    if (custom) { await saveAvatarUrl(p.id, custom); player = { ...p, avatar_url: custom }; }
    playSfx("click", 0.8);
    readyRef.current(player);
  };

  // جلسة موجودة بلا قبطان (رجوع من جوجل أو تأكيد البريد) → خطوة اختيار الاسم
  useEffect(() => {
    let alive = true;
    void captainForSession().then((c) => {
      if (!alive || !c.userId) return;
      if (c.player) return readyRef.current(c.player);
      setUsername(suggestName(c.meta["captain_name"]) || suggestName(c.meta["full_name"]) || suggestName(c.meta["name"]));
      if (typeof c.meta["avatar_index"] === "number") setAvatar(c.meta["avatar_index"] as number);
      setMode("finish");
    });
    return () => { alive = false; };
  }, []);

  // زر جوجل الرسمي داخل البطاقة (نافذة صغيرة فوق اللعبة — بلا مغادرة الموقع)
  useEffect(() => {
    if (mode !== "login" && mode !== "signup") return;
    const el = googleRef.current;
    if (!el) return;
    let alive = true;
    void mountGoogleButton(el, (r) => {
      if (!alive) return;
      if (r.error) return setError(r.error);
      if (r.player) return void finishWith(r.player);
      if (r.needsCaptain) { setMode("finish"); setError(null); void captainForSession().then((c) => setUsername((u) => u || suggestName(c.meta["full_name"]) || suggestName(c.meta["name"]))); }
    }, Math.min(320, el.clientWidth || 300)).then((ok) => { if (alive) setGoogleFallback(!ok); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const pickFile = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/") || f.size > 8 * 1024 * 1024) return setError("اختر صورة لا تتجاوز 8 ميجابايت");
    try { setCustom(await toPortrait(f)); setError(null); playSfx("click", 0.5); } catch { setError("تعذّر قراءة الصورة"); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setNotice(null); playSfx("click", 0.7);
    try {
      if (mode === "finish") {
        const r = await createCaptainForSession(username, avatar);
        if (r.error || !r.player) return setError(r.error ?? "تعذّر إنشاء القبطان");
        return void (await finishWith(r.player));
      }
      if (mode === "login") {
        const r = await signInCaptain(username, password);
        if (r.needsCaptain) { setMode("finish"); setUsername(""); return; }
        if (r.error || !r.player) return setError(r.error ?? "تعذّر الدخول");
        return void (await finishWith(r.player));
      }
      const r = via === "email" ? await signUpWithEmail(email, password, username, avatar) : await signUpCaptain(username, password, avatar);
      if (r.pendingEmail) { setMode("check"); setNotice(r.pendingEmail); return; }
      if (r.error || !r.player) return setError(r.error ?? "تعذّر إنشاء الحساب");
      await finishWith(r.player);
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    const r = await sendPasswordReset(username);
    if (r.error) setError(r.error); else { setError(null); setNotice("أرسلنا رابط تغيير كلمة المرور إلى بريدك"); }
  };

  const avatars = (
    <div className="gate-avatars">
      <span className="gate-label">اختر صورة القبطان</span>
      <div className="gate-grid">
        {CAPTAINS.map((src, i) => (
          <button key={src} type="button" aria-label={`صورة ${i + 1}`} className={!custom && avatar === i ? "gate-face on" : "gate-face"} onClick={() => { setAvatar(i); setCustom(null); playSfx("hover", 0.25); }}>
            <img src={src} alt="" />
          </button>
        ))}
        <button type="button" className={custom ? "gate-face gate-upload on" : "gate-face gate-upload"} onClick={() => fileRef.current?.click()} aria-label="رفع صورة من الجهاز">
          {custom ? <img src={custom} alt="" /> : <><Camera /><small>من جهازك</small></>}
        </button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );

  if (mode === "check") {
    return (
      <div className="daily-panel gate-panel">
        <header className="daily-head">
          <span className="daily-kicker">خطوة أخيرة</span>
          <h2 className="daily-title">افتح بريدك</h2>
          <p className="gate-sub">أرسلنا رابط تأكيد إلى <b dir="ltr">{notice}</b> — اضغطه وسترجع للعبة مباشرة وتكمل حسابك.</p>
        </header>
        <button type="button" className="tos-btn daily-claim" onClick={() => { setMode("login"); setNotice(null); }}><Anchor className="h-4 w-4" /> رجوع لتسجيل الدخول</button>
      </div>
    );
  }

  return (
    <div className="daily-panel gate-panel">
      <header className="daily-head">
        <span className="daily-kicker">بوابة العرش</span>
        <h2 className="daily-title">{mode === "login" ? "عودة القبطان" : mode === "finish" ? "سمِّ قبطانك" : "قبطان جديد"}</h2>
        <p className="gate-sub">{mode === "finish" ? "حسابك جاهز — اختر اسم القبطان وصورته لتبدأ" : "سجّل دخولك لتبحر وتحفظ صيدك وثروتك"}</p>
      </header>

      {mode !== "finish" && (
        <>
          <div className="gate-tabs">
            {(["login", "signup"] as const).map((m) => (
              <button key={m} type="button" className={mode === m ? "gate-tab on" : "gate-tab"} onClick={() => { setMode(m); setError(null); setNotice(null); playSfx("hover", 0.3); }}>
                {m === "login" ? "دخول" : "حساب جديد"}
              </button>
            ))}
          </div>

          <div className="gate-social">
            <div ref={googleRef} className="gate-google-slot" hidden={googleFallback} />
            {googleFallback && (
              <button type="button" className="gate-google" onClick={() => { playSfx("click", 0.6); void signInWithGoogleRedirect().then((r) => r.error && setError(r.error)); }}>
                <GoogleMark /> المتابعة بحساب جوجل
              </button>
            )}
          </div>
          <div className="gate-or"><span>أو</span></div>
        </>
      )}

      {mode === "signup" && (
        <div className="gate-via" role="radiogroup" aria-label="طريقة إنشاء الحساب">
          <button type="button" role="radio" aria-checked={via === "name"} className={via === "name" ? "on" : ""} onClick={() => setVia("name")}><User className="h-3.5 w-3.5" /> بالاسم فقط</button>
          <button type="button" role="radio" aria-checked={via === "email"} className={via === "email" ? "on" : ""} onClick={() => setVia("email")}><Mail className="h-3.5 w-3.5" /> بالبريد الإلكتروني</button>
        </div>
      )}

      {(mode === "signup" || mode === "finish") && avatars}

      <form onSubmit={submit} className="gate-form">
        {mode === "signup" && via === "email" && (
          <label className="gate-field"><Mail /><input value={email} onChange={(e) => setEmail(e.target.value)} type="email" maxLength={255} autoComplete="email" dir="ltr" placeholder="البريد الإلكتروني" /></label>
        )}
        <label className="gate-field"><User /><input value={username} onChange={(e) => setUsername(e.target.value)} maxLength={mode === "login" ? 255 : 16} autoComplete={mode === "login" ? "username" : "nickname"} dir="auto" placeholder={mode === "login" ? "اسم القبطان أو البريد" : "اسم القبطان"} /></label>
        {mode !== "finish" && (
          <label className="gate-field"><Lock /><input value={password} onChange={(e) => setPassword(e.target.value)} type="password" maxLength={72} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="كلمة المرور" /></label>
        )}
        {mode === "login" && isEmail(username) && <button type="button" className="gate-link" onClick={() => void forgot()}>نسيت كلمة المرور؟</button>}
        {error && <p className="gate-error" role="alert">{error}</p>}
        {notice && <p className="gate-notice" role="status">{notice}</p>}
        <div className="gate-actions">
          <button type="submit" disabled={busy} className="tos-btn daily-claim">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Anchor className="h-4 w-4" />}
            {mode === "login" ? "أبحر الآن" : mode === "finish" ? "ابدأ الإبحار" : "أنشئ حساب القبطان"}
          </button>
          <button type="button" className="gate-howto" onClick={() => { playSfx("click", 0.5); setHowto(true); }} aria-label="كيف ألعب">
            <BookOpen className="h-4 w-4" /><span>كيف ألعب</span>
          </button>
        </div>
        {mode === "finish" && <button type="button" className="gate-link" onClick={() => { void signOutCaptain().then(() => setMode("login")); }}>استخدام حساب آخر</button>}
      </form>
      <p className="gate-note"><ShieldCheck className="h-3.5 w-3.5" /> الاسم محجوز لك وحدك، ولك معرّف قبطان فريد داخل اللعبة</p>
      {howto && <HowToPlay onClose={() => setHowto(false)} />}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
