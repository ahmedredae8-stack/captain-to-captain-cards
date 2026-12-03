/**
 * frameCache.ts — يجلب الإطار المجهّز لأي قبطان من player_public_profiles مرة واحدة
 * ويشاركه بين كل الصور (الشات، سجل القراصنة، القتال، القبيلة...).
 * أي تغيير يعمله القبطان يصل لحظياً عبر Realtime على player_ocean_state.profile_rev.
 */
import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

const frames = new Map<string, number>();
const fetchedAt = new Map<string, number>();
const listeners = new Set<() => void>();
let version = 0;
let queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
let channelStarted = false;

const UUID = /^[0-9a-f-]{36}$/i;
const emit = () => { version++; listeners.forEach((l) => l()); };

async function flush() {
  timer = null;
  const ids = [...queue];
  queue = new Set();
  if (!ids.length) return;
  const { data } = await supabase.from("player_public_profiles").select("id,frame_index").in("id", ids);
  for (const row of ((data ?? []) as unknown) as { id: string; frame_index: number | null }[]) {
    frames.set(row.id, Number(row.frame_index) || 0);
  }
  for (const id of ids) fetchedAt.set(id, Date.now());
  emit();
}

function request(id: string, force = false) {
  if (!UUID.test(id)) return;
  const last = fetchedAt.get(id) ?? 0;
  if (!force && Date.now() - last < 60_000) return;
  fetchedAt.set(id, Date.now());
  queue.add(id);
  if (!timer) timer = setTimeout(() => void flush(), 60);
}

function startChannel() {
  if (channelStarted || typeof window === "undefined") return;
  channelStarted = true;
  supabase
    .channel(`frame-cache-${Date.now()}`)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "player_ocean_state" }, (payload) => {
      const id = (payload.new as { player_id?: string } | null)?.player_id;
      if (id && frames.has(id)) request(id, true);
    })
    .subscribe();
}

/** يسجل إطاراً معروفاً مسبقاً (مثلاً من صف ملف عام تم جلبه). */
export function primeFrame(id: string | null | undefined, frame: number | null | undefined) {
  if (!id || typeof frame !== "number") return;
  if (frames.get(id) === frame) return;
  frames.set(id, frame);
  fetchedAt.set(id, Date.now());
  emit();
}

const subscribe = (cb: () => void) => { listeners.add(cb); return () => listeners.delete(cb); };
const getVersion = () => version;

/** رقم إطار القبطان (0 أثناء التحميل أو للبوتات). */
export function usePlayerFrame(id: string | null | undefined): number {
  useSyncExternalStore(subscribe, getVersion, () => 0);
  useEffect(() => {
    if (!id) return;
    startChannel();
    request(id);
  }, [id]);
  return id ? frames.get(id) ?? 0 : 0;
}
