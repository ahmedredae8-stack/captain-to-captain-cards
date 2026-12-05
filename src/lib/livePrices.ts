/**
 * livePrices.ts — أسعار المتجر الحية من قاعدة البيانات.
 * الخادم (جدول store_items و frame_catalog) هو مصدر السعر الوحيد؛ هذا الملف يجلبها
 * ويحدّث كائنات STORE_ITEMS وأسعار الإطارات في مكانها، فكل نافذة تعرض السعر الذي سيُخصم فعلاً.
 * أي تعديل من استوديو الأسعار في صفحة الأدمن يصل لكل اللاعبين لحظياً.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { STORE_ITEMS } from "@/lib/storeCatalog";
import { FRAME_PRICE_OVERRIDE, type Price } from "@/lib/luxuryCosmetics";

/** المنتجات التي أخفاها المشرف (لا تظهر في المتجر). */
export const hiddenStoreItems = new Set<string>();

export const PRICES_UPDATED = "tos:prices-updated";

type StoreRow = { id: string; price: number; currency: "coin" | "gem"; power: number; hours: number; gems: number; hidden: boolean };
type FrameRow = { id: number; currency: "free" | "gold" | "gems"; price: number };

let version = 0;
let loading: Promise<void> | null = null;
let channelStarted = false;

function applyStore(rows: StoreRow[]) {
  hiddenStoreItems.clear();
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const item of STORE_ITEMS) {
    const r = byId.get(item.id);
    if (!r) continue;
    item.price = Math.max(0, Number(r.price) || 0);
    item.currency = r.currency === "gem" ? "gem" : "coin";
    item.power = Number(r.power) || item.power;
    item.hours = Number(r.hours) || 0;
    item.gems = Number(r.gems) || 0;
    if (r.hidden) hiddenStoreItems.add(item.id);
  }
}

function applyFrames(rows: FrameRow[]) {
  for (const key of Object.keys(FRAME_PRICE_OVERRIDE)) delete FRAME_PRICE_OVERRIDE[Number(key)];
  for (const r of rows) {
    const kind: Price["kind"] = r.currency === "gems" ? "gems" : r.currency === "free" ? "free" : "gold";
    FRAME_PRICE_OVERRIDE[r.id] = { kind, value: Math.max(0, Number(r.price) || 0) };
  }
}

async function load() {
  const db = supabase as unknown as { from: (t: string) => any };
  const [store, frames] = await Promise.all([
    db.from("store_items").select("id,price,currency,power,hours,gems,hidden"),
    db.from("frame_catalog").select("id,currency,price"),
  ]);
  if (!store.error && Array.isArray(store.data)) applyStore(store.data as StoreRow[]);
  if (!frames.error && Array.isArray(frames.data)) applyFrames(frames.data as FrameRow[]);
  version += 1;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(PRICES_UPDATED, { detail: version }));
}

export function refreshLivePrices() {
  loading = load().catch(() => undefined).finally(() => { loading = null; });
  return loading;
}

function startChannel() {
  if (channelStarted || typeof window === "undefined") return;
  channelStarted = true;
  supabase
    .channel(`live-prices-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes" as never, { event: "*", schema: "public", table: "store_items" } as never, () => void refreshLivePrices())
    .on("postgres_changes" as never, { event: "*", schema: "public", table: "frame_catalog" } as never, () => void refreshLivePrices())
    .subscribe();
}

/** يرجع رقم نسخة يتغير كلما تغيّرت الأسعار — ضعه في deps لإعادة الرسم. */
export function useLivePrices(): number {
  const [v, setV] = useState(version);
  useEffect(() => {
    const on = (e: Event) => setV(Number((e as CustomEvent).detail) || version);
    window.addEventListener(PRICES_UPDATED, on);
    if (version === 0 && !loading) void refreshLivePrices();
    startChannel();
    return () => window.removeEventListener(PRICES_UPDATED, on);
  }, []);
  return v;
}
