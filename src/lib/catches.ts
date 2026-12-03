import { FISH_ART } from "@/lib/art";
import { supabase } from "@/integrations/supabase/client";

export const FISH = [
  { id: "sardine", name: "سردين", img: FISH_ART.sardine, price: 12, weight: 50 },
  { id: "mackerel", name: "ماكريل", img: FISH_ART.mackerel, price: 34, weight: 25 },
  { id: "tuna", name: "تونة", img: FISH_ART.tuna, price: 92, weight: 12 },
  { id: "swordfish", name: "سمك السيف", img: FISH_ART.swordfish, price: 175, weight: 7 },
  { id: "turtle", name: "سلحفاة", img: FISH_ART.turtle, price: 214, weight: 4 },
  { id: "pearl", name: "محار اللؤلؤ", img: FISH_ART.pearl, price: 480, weight: 2 },
] as const;
export type FishId = (typeof FISH)[number]["id"];
export const CATCHES_UPDATED = "tos:catches";

/** Rolls a random haul of 1-3 species. */
export function rollHaul(): { id: FishId; qty: number }[] {
  const total = FISH.reduce((s, f) => s + f.weight, 0);
  const picks = new Map<FishId, number>();
  const kinds = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < kinds; i++) {
    let r = Math.random() * total;
    const f = FISH.find((x) => (r -= x.weight) < 0) ?? FISH[0];
    picks.set(f.id, (picks.get(f.id) ?? 0) + 1 + Math.floor(Math.random() * 6));
  }
  return [...picks].map(([id, qty]) => ({ id, qty }));
}

/**
 * @deprecated السمك يدخل المخزن من الخادم فقط عند استلام رحلة صيد (claim_fishing_trip)
 * حتى لا يستطيع أحد إضافة سمك لنفسه من المتصفح.
 */
export async function saveHaul(_haul: { id: FishId; qty: number }[]) {
  return false;
}

export async function loadInventory() {
  const { data } = await supabase.from("catches").select("fish_id,qty");
  const totals: Record<string, number> = {};
  for (const r of data ?? []) totals[r.fish_id] = (totals[r.fish_id] ?? 0) + r.qty;
  return totals;
}

/** يبيع كل الكمية من نوع واحد عبر الخادم. */
export async function sellFish(fishId: string) {
  const inv = await loadInventory();
  const have = inv[fishId] ?? 0;
  return have > 0 ? sellFishQty(fishId, have, have) : false;
}

/** بيع ذري على الخادم: يتحقق من الكمية ويضيف الذهب لنفس محفظة الهيدر. */
export async function sellFishQty(fishId: string, qty: number, _have?: number) {
  if (qty <= 0) return false;
  const { sellFish: sellOnServer } = await import("@/lib/economy");
  const r = await sellOnServer(fishId, qty);
  window.dispatchEvent(new Event(CATCHES_UPDATED));
  return r.ok;
}

/** Deterministic hourly price curve for a fish (12 points, last = now). */
export function priceCurve(base: number, hours = 12) {
  const now = new Date();
  const pts: { label: string; price: number }[] = [];
  for (let i = hours - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 3600_000);
    const h = d.getHours();
    const seed = Math.sin((d.getDate() * 24 + h) * 12.9898 + base) * 43758.5453;
    const r = seed - Math.floor(seed);
    pts.push({ label: `${h % 12 || 12}\n${h < 12 ? "am" : "pm"}`, price: Math.round(base * (0.6 + r * 0.9) * 10) / 10 });
  }
  return pts;
}
