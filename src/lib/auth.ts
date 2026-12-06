import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { savePlayerId, type Player } from "@/lib/player";

/**
 * دخول القبطان — ثلاث طرق، وكل الحسابات القديمة تبقى كما هي:
 *  1) اسم القبطان + كلمة المرور (النظام القديم: عنوان داخلي captain-…@islandbay.local)
 *  2) البريد الإلكتروني + كلمة المرور (حساب جديد ببريد حقيقي، أو دخول ببريد مربوط)
 *  3) جوجل — نافذة جوجل الصغيرة فوق اللعبة نفسها (بدون مغادرة موقعك) لما يكون VITE_GOOGLE_CLIENT_ID مضبوط،
 *     وإلا تحويل سريع لجوجل ثم الرجوع لنفس رابط لعبتك.
 */

export const nameSchema = z
  .string()
  .trim()
  .min(3, { message: "اسم القبطان يجب أن يكون 3 أحرف على الأقل" })
  .max(16, { message: "اسم القبطان يجب ألا يزيد عن 16 حرفًا" })
  .regex(/^[\p{L}\p{N}_ ]+$/u, { message: "الاسم يقبل الحروف والأرقام والشرطة السفلية فقط" });

const passwordSchema = z
  .string()
  .min(6, { message: "كلمة المرور يجب أن تكون 6 أحرف على الأقل" })
  .max(72, { message: "كلمة المرور طويلة جدًا" });

const emailSchema = z.string().trim().toLowerCase().email({ message: "اكتب بريدًا إلكترونيًا صحيحًا" }).max(255);

export const credentialsSchema = z.object({ username: nameSchema, password: passwordSchema });

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

export function normalizeUsername(username: string) {
  return username.trim().replace(/\s+/g, " ").toLocaleLowerCase("ar");
}

/** Deterministic ASCII address derived from the nickname (username-only login). */
async function syntheticEmail(usernameNorm: string) {
  const bytes = new TextEncoder().encode(`islandbay:${usernameNorm}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `captain-${hex.slice(0, 24)}@islandbay.local`;
}

type Result = { player?: Player; error?: string; pendingEmail?: string; needsCaptain?: boolean };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (fn: string, args?: Record<string, unknown>) => (supabase as any).rpc(fn, args) as Promise<{ data: any; error: { message: string } | null }>;

const authErrorAr = (m?: string) => {
  const s = (m ?? "").toLowerCase();
  if (s.includes("already") || s.includes("registered")) return "هذا البريد مسجّل من قبل — سجّل الدخول بدلاً من ذلك";
  if (s.includes("not confirmed")) return "افتح بريدك واضغط رابط التأكيد أولاً";
  if (s.includes("rate") || s.includes("too many")) return "محاولات كثيرة، انتظر دقيقة ثم جرّب";
  if (s.includes("password")) return "كلمة المرور ضعيفة — استخدم 6 أحرف أو أكثر";
  return "تعذّر إكمال العملية، حاول مرة أخرى";
};

/** القبطان المرتبط بالجلسة الحالية (أو null لو الحساب جديد بدون قبطان). */
export async function captainForSession(): Promise<{ userId: string | null; email: string | null; meta: Record<string, unknown>; player: Player | null }> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return { userId: null, email: null, meta: {}, player: null };
  const { data: row } = await supabase.from("players").select("*").eq("user_id", user.id).maybeSingle();
  if (row) savePlayerId((row as Player).id);
  const email = user.email && !user.email.endsWith("@islandbay.local") ? user.email : null;
  return { userId: user.id, email, meta: (user.user_metadata ?? {}) as Record<string, unknown>, player: (row as Player) ?? null };
}

/** إنشاء صف القبطان للجلسة الحالية (بعد جوجل أو تأكيد البريد). */
export async function createCaptainForSession(name: string, avatar = 0): Promise<Result> {
  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "اسم غير صالح" };
  const { data: s } = await supabase.auth.getSession();
  const user = s.session?.user;
  if (!user) return { error: "انتهت الجلسة، سجّل الدخول مرة أخرى" };
  const clean = parsed.data.trim().replace(/\s+/g, " ");
  const { data, error } = await supabase
    .from("players")
    .insert({ name: clean, username_norm: normalizeUsername(clean), user_id: user.id, avatar_index: avatar })
    .select("*")
    .single();
  if (error) return { error: error.message.includes("duplicate") || error.code === "23505" ? "هذا الاسم محجوز، جرّب اسمًا آخر" : "تعذّر إنشاء القبطان" };
  savePlayerId((data as Player).id);
  return { player: data as Player };
}

/** حساب جديد بالاسم وكلمة المرور (نفس النظام القديم تمامًا). */
export async function signUpCaptain(username: string, password: string, avatar = 0): Promise<Result> {
  const parsed = credentialsSchema.safeParse({ username, password });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" };

  const name = parsed.data.username.trim().replace(/\s+/g, " ");
  const norm = normalizeUsername(name);

  const { data: free } = await rpc("captain_name_free", { _name: name });
  if (free === false) return { error: "هذا الاسم محجوز، جرّب اسمًا آخر" };

  const email = await syntheticEmail(norm);
  const { data: auth, error: authError } = await supabase.auth.signUp({ email, password: parsed.data.password });
  if (authError || !auth.user) {
    return { error: authError?.message.includes("already") ? "هذا الاسم محجوز" : "تعذّر إنشاء الحساب" };
  }
  return createCaptainForSession(name, avatar);
}

/** حساب جديد ببريد حقيقي: البريد + كلمة المرور + اسم القبطان. */
export async function signUpWithEmail(emailRaw: string, password: string, name: string, avatar = 0): Promise<Result> {
  const e = emailSchema.safeParse(emailRaw);
  if (!e.success) return { error: e.error.issues[0]?.message ?? "بريد غير صالح" };
  const p = passwordSchema.safeParse(password);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "كلمة مرور غير صالحة" };
  const n = nameSchema.safeParse(name);
  if (!n.success) return { error: n.error.issues[0]?.message ?? "اسم غير صالح" };

  const { data: free } = await rpc("captain_name_free", { _name: n.data });
  if (free === false) return { error: "هذا الاسم محجوز، جرّب اسمًا آخر" };

  const { data, error } = await supabase.auth.signUp({
    email: e.data,
    password: p.data,
    options: {
      emailRedirectTo: `${window.location.origin}/`,
      data: { captain_name: n.data.trim(), avatar_index: avatar },
    },
  });
  if (error || !data.user) return { error: authErrorAr(error?.message) };
  // لو تأكيد البريد مطفأ → جلسة فورية؛ وإلا ننتظر ضغط رابط التأكيد
  if (!data.session) return { pendingEmail: e.data };
  return createCaptainForSession(n.data, avatar);
}

/** الدخول بالاسم أو بالبريد. الاسم يعمل حتى بعد تغييره من الإعدادات. */
export async function signInCaptain(username: string, password: string): Promise<Result> {
  const p = passwordSchema.safeParse(password);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "بيانات غير صالحة" };
  const raw = username.trim();
  let email: string;
  if (isEmail(raw)) {
    email = raw.toLowerCase();
  } else {
    const n = nameSchema.safeParse(raw);
    if (!n.success) return { error: n.error.issues[0]?.message ?? "بيانات غير صالحة" };
    const norm = normalizeUsername(n.data);
    // بعد تغيير الاسم: الخادم يرجع عنوان الدخول الداخلي القديم لهذا القبطان
    const { data: key } = await rpc("captain_login_key", { _name: n.data });
    email = typeof key === "string" && key ? key : await syntheticEmail(norm);
  }
  const { data: auth, error } = await supabase.auth.signInWithPassword({ email, password: p.data });
  if (error || !auth.user) {
    if (error?.message.toLowerCase().includes("not confirmed")) return { error: "افتح بريدك واضغط رابط التأكيد أولاً" };
    return { error: isEmail(raw) ? "البريد أو كلمة المرور غير صحيحة" : "الاسم أو كلمة المرور غير صحيحة (لو ربطت بريدك، ادخل بالبريد)" };
  }
  const { data } = await supabase.from("players").select("*").eq("user_id", auth.user.id).maybeSingle();
  if (!data) return { needsCaptain: true };
  savePlayerId((data as Player).id);
  return { player: data as Player };
}

/** نسيت كلمة المرور (للحسابات ذات البريد الحقيقي). */
export async function sendPasswordReset(emailRaw: string): Promise<{ ok?: boolean; error?: string }> {
  const e = emailSchema.safeParse(emailRaw);
  if (!e.success) return { error: "اكتب بريدك الإلكتروني في خانة الدخول أولاً" };
  const { error } = await supabase.auth.resetPasswordForEmail(e.data, { redirectTo: `${window.location.origin}/settings` });
  return error ? { error: authErrorAr(error.message) } : { ok: true };
}

/* ───────────────────────── جوجل ───────────────────────── */

type GoogleId = {
  initialize: (o: Record<string, unknown>) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
  prompt: () => void;
};
declare global { interface Window { google?: { accounts?: { id?: GoogleId } } } }

export const GOOGLE_CLIENT_ID: string = (import.meta.env["VITE_GOOGLE_CLIENT_ID"] as string | undefined) ?? "";

let gisLoading: Promise<GoogleId | null> | null = null;
function loadGoogleIdentity(): Promise<GoogleId | null> {
  if (typeof window === "undefined" || !GOOGLE_CLIENT_ID) return Promise.resolve(null);
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  gisLoading ??= new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve(window.google?.accounts?.id ?? null);
    s.onerror = () => { gisLoading = null; resolve(null); };
    document.head.appendChild(s);
  });
  return gisLoading;
}

async function sha256Hex(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * يرسم زر جوجل الرسمي داخل بطاقة اللعبة. الضغط عليه يفتح نافذة اختيار الحساب الصغيرة من جوجل
 * فوق اللعبة، ثم يرجع اللاعب مسجلاً بدون مغادرة الموقع. يرجع false لو مفتاح جوجل غير مضبوط.
 */
export async function mountGoogleButton(el: HTMLElement, onDone: (r: Result) => void, width = 300): Promise<boolean> {
  const gid = await loadGoogleIdentity();
  if (!gid) return false;
  const raw = crypto.randomUUID() + crypto.randomUUID();
  const hashed = await sha256Hex(raw);
  gid.initialize({
    client_id: GOOGLE_CLIENT_ID,
    nonce: hashed,
    use_fedcm_for_prompt: true,
    ux_mode: "popup",
    callback: async (resp: { credential?: string }) => {
      if (!resp.credential) return onDone({ error: "أُلغي الدخول بجوجل" });
      const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: resp.credential, nonce: raw });
      if (error) return onDone({ error: "تعذّر الدخول بجوجل — تأكد من تفعيل جوجل في إعدادات المصادقة" });
      const c = await captainForSession();
      onDone(c.player ? { player: c.player } : { needsCaptain: true });
    },
  });
  el.innerHTML = "";
  gid.renderButton(el, { type: "standard", theme: "filled_black", size: "large", shape: "pill", text: "continue_with", locale: "ar", width });
  return true;
}

/** احتياطي بدون مفتاح جوجل: تحويل لجوجل ثم الرجوع لنفس صفحة لعبتك. */
export async function signInWithGoogleRedirect(): Promise<{ error?: string }> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: "select_account" } },
  });
  return error ? { error: "جوجل غير مفعّل بعد في إعدادات المصادقة" } : {};
}

/* ───────────────────────── الملف الشخصي ───────────────────────── */

export type CaptainIdentity = { captain_code: number; email: string | null; providers: string[]; name_changed_at: string | null; is_admin: boolean };

export async function myIdentity(): Promise<CaptainIdentity | null> {
  const { data } = await rpc("my_identity");
  const row = Array.isArray(data) ? data[0] : data;
  return row ? (row as CaptainIdentity) : null;
}

const RENAME_ERR: Record<string, string> = {
  bad_name: "الاسم من 3 إلى 16 حرفًا، حروف وأرقام فقط",
  name_taken: "هذا الاسم محجوز لقبطان آخر",
  name_cooldown: "يمكنك تغيير الاسم مرة كل 24 ساعة",
  not_signed_in: "سجّل الدخول أولاً",
};
export async function renameCaptain(name: string): Promise<{ name?: string; error?: string }> {
  const n = nameSchema.safeParse(name);
  if (!n.success) return { error: n.error.issues[0]?.message ?? "اسم غير صالح" };
  const { data, error } = await rpc("rename_captain", { _name: n.data });
  if (error) { const k = Object.keys(RENAME_ERR).find((x) => error.message.includes(x)); return { error: (k && RENAME_ERR[k]) || "تعذّر تغيير الاسم" }; }
  return { name: data as string };
}

/** ربط بريد حقيقي بحساب الاسم القديم (يصل رابط تأكيد للبريد). بعد التأكيد يكون الدخول بالبريد. */
export async function linkEmail(emailRaw: string): Promise<{ ok?: boolean; error?: string }> {
  const e = emailSchema.safeParse(emailRaw);
  if (!e.success) return { error: e.error.issues[0]?.message ?? "بريد غير صالح" };
  const { error } = await supabase.auth.updateUser({ email: e.data }, { emailRedirectTo: `${window.location.origin}/settings` });
  return error ? { error: authErrorAr(error.message) } : { ok: true };
}

/* ───────────────────────── الأدمن ───────────────────────── */

export type AdminRow = { user_id: string; name: string; captain_code: number | null; is_me: boolean };
export async function listAdmins(): Promise<AdminRow[]> {
  const { data } = await rpc("admin_list_admins");
  return (data as AdminRow[]) ?? [];
}
const ADMIN_ERR: Record<string, string> = {
  not_admin: "هذه العملية للأدمن فقط",
  captain_not_found: "لا يوجد قبطان بهذا المعرّف أو الاسم",
  cannot_remove_self: "لا يمكنك إزالة صلاحيتك بنفسك",
};
export async function setAdmin(who: string, make: boolean): Promise<{ name?: string; error?: string }> {
  const { data, error } = await rpc("admin_set_admin", { _who: who.trim(), _make: make });
  if (error) { const k = Object.keys(ADMIN_ERR).find((x) => error.message.includes(x)); return { error: (k && ADMIN_ERR[k]) || "تعذّر التنفيذ" }; }
  return { name: data as string };
}

export async function signOutCaptain() {
  await supabase.auth.signOut();
}
