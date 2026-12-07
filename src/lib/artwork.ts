import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getPublishedArtworkUrl, getPublishedArtworkUrls } from "@/lib/artwork.functions";

export type ArtworkPose = {
  id: string;
  category: "ship" | "rocket" | "background" | "store";
  subject: string;
  pose: "idle" | "cast" | "submerged" | "haul" | "flight" | "explosion" | "fire" | "smoke" | "fade" | "day" | "night";
  image_path: string;
  created_by: string;
};

export async function isArtworkAdmin() {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  const { data } = await supabase.from("user_roles").select("id").eq("user_id", auth.user.id).eq("role", "admin").maybeSingle();
  return Boolean(data);
}

export async function listArtwork() {
  const { data, error } = await supabase.from("artwork_poses").select("id,category,subject,pose,image_path,created_by").order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ArtworkPose[];
}

export const ARTWORK_UPDATED = "island-bay:artwork-updated";
export const isVideoPath = (path: string) => /\.(mp4|webm)$/i.test(path);

/* ════════════════════════════════════════════════════════════════════
 *  مخزن صور الأدمن المشترك — نسخة واحدة للعبة كلها
 *  قبل: كل بطاقة سفينة/نافذة تفتح اتصالًا خاصًا وتطلب كل صورة بطلب منفصل
 *       وتحصل على رابط جديد كل مرة ⇒ نفس الصورة تُنزَّل عشرات المرات وتثقل الهاتف.
 *  الآن: طلب واحد لكل الروابط، الرابط نفسه يُعاد استخدامه ⇒ الصورة تُنزَّل مرة واحدة.
 * ════════════════════════════════════════════════════════════════════ */

type Snapshot = {
  /** "<subject>:<pose>" → رابط الصورة (الأحدث يفوز) */
  map: Record<string, string>;
  /** أحدث خلفية بحر رفعها الأدمن */
  bg: { url: string; video: boolean } | null;
  /** تم أول تحميل (نجح أو فشل) */
  ready: boolean;
};

const RESIGN_AFTER_MS = 5 * 3600_000; // الرابط صالح 6 ساعات — نجدده بعد 5
const urlCache = new Map<string, { url: string; at: number }>();
let snap: Snapshot = { map: {}, bg: null, ready: false };
const subs = new Set<() => void>();
let inflight: Promise<void> | null = null;
let wired = false;
let lastRefresh = 0;

function emit(next: Snapshot) {
  snap = next;
  subs.forEach((fn) => fn());
}

async function signAll(paths: string[]): Promise<void> {
  const now = Date.now();
  const need = paths.filter((p) => { const c = urlCache.get(p); return !c || now - c.at > RESIGN_AFTER_MS; });
  if (!need.length) return;
  try {
    const signed = await getPublishedArtworkUrls({ data: { paths: need } });
    for (const [p, url] of Object.entries(signed ?? {})) urlCache.set(p, { url, at: now });
  } catch {
    // الخادم القديم/غير مسجل: احتياطي بطلبات متوازية (لا متتالية)
    await Promise.all(need.map(async (p) => {
      try { const url = await getPublishedArtworkUrl({ data: { path: p } }); if (url) urlCache.set(p, { url, at: now }); } catch { /* skip */ }
    }));
  }
}

async function load(): Promise<void> {
  try {
    const rows = await listArtwork();
    await signAll(rows.map((r) => r.image_path));
    const map: Record<string, string> = {};
    let bg: Snapshot["bg"] = null;
    for (const row of rows) {
      const url = urlCache.get(row.image_path)?.url;
      if (!url) continue;
      const key = `${row.subject}:${row.pose}`;
      if (!(key in map)) map[key] = url; // الأحدث أولاً (الترتيب تنازلي)
      if (!bg && row.category === "background") bg = { url, video: isVideoPath(row.image_path) };
    }
    const same = snap.ready && JSON.stringify(map) === JSON.stringify(snap.map) && JSON.stringify(bg) === JSON.stringify(snap.bg);
    if (!same) emit({ map, bg, ready: true });
    else if (!snap.ready) emit({ ...snap, ready: true });
  } catch {
    if (!snap.ready) emit({ ...snap, ready: true });
  }
}

/** يحمّل كل صور الأدمن مرة واحدة (المقدمة تنتظره قبل فتح اللعبة). */
export function primeArtwork(force = false): Promise<void> {
  wire();
  if (inflight) return inflight;
  if (!force && snap.ready && Date.now() - lastRefresh < 20_000) return Promise.resolve();
  lastRefresh = Date.now();
  inflight = load().finally(() => { inflight = null; });
  return inflight;
}

/** آخر نسخة من الخريطة بدون React (للمقدمة والمحركات). */
export function artworkSnapshot(): Snapshot { return snap; }

function wire() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  const refresh = () => void primeArtwork(true);
  window.addEventListener(ARTWORK_UPDATED, refresh);
  if (typeof BroadcastChannel !== "undefined") {
    const ch = new BroadcastChannel(ARTWORK_UPDATED);
    ch.onmessage = refresh;
  }
  // اتصال واحد فقط للعبة كلها (بدل اتصال لكل بطاقة)
  supabase
    .channel("artwork-poses-shared")
    .on("postgres_changes", { event: "*", schema: "public", table: "artwork_poses" }, refresh)
    .subscribe();
  // عند الرجوع للعبة: تحديث خفيف كل دقيقتين كحد أقصى
  window.addEventListener("focus", () => { if (Date.now() - lastRefresh > 120_000) void primeArtwork(); });
  window.setInterval(() => { if (!document.hidden) void primeArtwork(true); }, 30 * 60_000);
}

function subscribe(fn: () => void) {
  subs.add(fn);
  if (!snap.ready) void primeArtwork();
  else wire();
  return () => { subs.delete(fn); };
}
const getMap = () => snap.map;
const getBg = () => snap.bg;
const EMPTY: Record<string, string> = {};
const serverMap = () => EMPTY;
const serverBg = () => null;

/** Map of "<itemKey>:<pose>" → signed image URL for admin-published art (مشتركة لكل اللعبة). */
export function useArtworkMap(): Record<string, string> {
  return useSyncExternalStore(subscribe, getMap, serverMap);
}

/** Newest admin-uploaded sea background (image or looping video), if any. */
export function useSeaBackground(): { url: string; video: boolean } | null {
  return useSyncExternalStore(subscribe, getBg, serverBg);
}

/** رابط صورة واحدة — من الكاش إن وُجد حتى لا يتغير الرابط ويعاد التنزيل. */
export async function artworkUrl(path: string): Promise<string> {
  const c = urlCache.get(path);
  if (c && Date.now() - c.at < RESIGN_AFTER_MS) return c.url;
  const url = await getPublishedArtworkUrl({ data: { path } });
  if (url) urlCache.set(path, { url, at: Date.now() });
  return url;
}

/** Tell every open tab and the current page that admin artwork changed. */
export function announceArtworkUpdate() {
  window.dispatchEvent(new Event(ARTWORK_UPDATED));
  if (typeof BroadcastChannel !== "undefined") { const c = new BroadcastChannel(ARTWORK_UPDATED); c.postMessage(Date.now()); c.close(); }
}

export async function deleteArtwork(subject: string, pose = "idle") {
  const { error } = await supabase.from("artwork_poses").delete().eq("subject", subject).eq("pose", pose);
  if (!error) announceArtworkUpdate();
  return error;
}
