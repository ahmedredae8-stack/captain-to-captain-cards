/**
 * unread.ts — عدّاد الرسائل الخاصة غير المقروءة والتنبيهات غير المشاهدة، من قاعدة البيانات مباشرة.
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const UNREAD_CHANGED = "tos:unread-changed";

const rpc = (fn: string, args?: Record<string, unknown>) =>
  (supabase as unknown as { rpc: (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> }).rpc(fn, args);

/** عدد الرسائل غير المقروءة لكل قبطان أرسل لك. */
export function useUnreadMessages(meId: string | null | undefined) {
  const [byPeer, setByPeer] = useState<Record<string, number>>({});
  const load = useCallback(async () => {
    if (!meId) { setByPeer({}); return; }
    const { data, error } = await rpc("unread_message_counts");
    if (!error && data && typeof data === "object") setByPeer(data as Record<string, number>);
  }, [meId]);
  useEffect(() => {
    void load();
    const onChange = () => void load();
    window.addEventListener(UNREAD_CHANGED, onChange);
    if (!meId) return () => window.removeEventListener(UNREAD_CHANGED, onChange);
    const ch = supabase
      .channel(`unread-${meId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes" as never, { event: "INSERT", schema: "public", table: "messages", filter: `recipient_id=eq.${meId}` } as never, onChange)
      .subscribe();
    return () => { window.removeEventListener(UNREAD_CHANGED, onChange); void supabase.removeChannel(ch); };
  }, [load, meId]);
  const total = Object.values(byPeer).reduce((s, n) => s + Number(n || 0), 0);
  return { byPeer, total, reload: load };
}

export async function markThreadRead(peerId: string) {
  await rpc("mark_thread_read", { _peer: peerId });
  window.dispatchEvent(new Event(UNREAD_CHANGED));
}

/** عدد التنبيهات (هجوم، نهب، هدية، حارس...) التي لم تشاهدها بعد. */
export function useUnseenAlerts(meId: string | null | undefined) {
  const [count, setCount] = useState(0);
  const load = useCallback(async () => {
    if (!meId) { setCount(0); return; }
    const { data, error } = await rpc("unseen_alerts_count");
    if (!error) setCount(Number(data) || 0);
  }, [meId]);
  useEffect(() => {
    void load();
    const onChange = () => void load();
    window.addEventListener(UNREAD_CHANGED, onChange);
    if (!meId) return () => window.removeEventListener(UNREAD_CHANGED, onChange);
    const ch = supabase
      .channel(`alerts-${meId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "ocean_events", filter: `target_id=eq.${meId}` } as never, onChange)
      .subscribe();
    return () => { window.removeEventListener(UNREAD_CHANGED, onChange); void supabase.removeChannel(ch); };
  }, [load, meId]);
  return { count, reload: load };
}

export async function markAlertsSeen() {
  await rpc("mark_ocean_events_seen");
  window.dispatchEvent(new Event(UNREAD_CHANGED));
}
