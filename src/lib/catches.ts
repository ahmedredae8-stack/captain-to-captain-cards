import { FISH_ART } from "@/lib/art";
import { supabase } from "@/integrations/supabase/client";
import fishData from "@/data/fish.json";

type ArtKey = keyof typeof FISH_ART;

export type FishInfo = {
  id: string;
  name: string;
  img: string;
  price: number;
  weight: number;
  /** درجة تلوين الصورة حتى يكون لكل سمكة شكل مميز */
  hue: number;
  rarity: string;
  /** السفينة التي تصطاد هذه السمكة (لا يوجد للأسماك القديمة) */
  shipId?: number;
  shipCode?: string;
  tier?: number;
  order: number;
  legacy?: boolean;
};

/** نوع سمك واحد لكل سفينة — بالترتيب: السفينة 1 مستوى 1، السفينة 1 مستوى 2، ... ثم السفينة 2 مستوى 1. */
const SHIP_FISH: FishInfo[] = (fishData.fish as {
  id: string; order: number; ship_id: number; ship_code: string; tier: number; name: string; rarity: string; price: number; art: string; hue: number;
}[]).map((f) => ({
  id: f.id,
  name: f.name,
  img: FISH_ART[(f.art as ArtKey)] ?? FISH_ART.sardine,
  price: f.price,
  weight: 10,
  hue: f.hue,
  rarity: f.rarity,
  shipId: f.ship_id,
  shipCode: f.ship_code,
  tier: f.tier,
  order: f.order,
}));

/** الأسماك القديمة: تبقى قابلة للبيع لمن يملكها، لكنها لم تعد تُصطاد. */
const LEGACY_FISH: FishInfo[] = [
  { id: "sardine", name: "سردين قديم", img: FISH_ART.sardine, price: 12, weight: 50, hue: 0, rarity: "شائع", order: 1001, legacy: true },
  { id: "mackerel", name: "ماكريل", img: FISH_ART.mackerel, price: 34, weight: 25, hue: 0, rarity: "شائع", order: 1002, legacy: true },
  { id: "tuna", name: "تونة", img: FISH_ART.tuna, price: 92, weight: 12, hue: 0, rarity: "نادر", order: 1003, legacy: true },
  { id: "swordfish", name: "سمك السيف", img: FISH_ART.swordfish, price: 175, weight: 7, hue: 0, rarity: "نادر", order: 1004, legacy: true },
  { id: "turtle", name: "سلحفاة", img: FISH_ART.turtle, price: 214, weight: 4, hue: 0, rarity: "ملحمي", order: 1005, legacy: true },
  { id: "pearl", name: "محار اللؤلؤ", img: FISH_ART.pearl, price: 480, weight: 2, hue: 0, rarity: "أسطوري", order: 1006, legacy: true },
];

export const FISH: FishInfo[] = [...SHIP_FISH, ...LEGACY_FISH];
export type FishId = string;
export const CATCHES_UPDATED = "tos:catches";

export const fishById = (id: string) => FISH.find((f) => f.id === id);
export const fishForShip = (shipId: number) => SHIP_FISH.find((f) => f.shipId === shipId);
/** تلوين صورة السمكة حسب نوعها */
export const fishImgStyle = (f: Pick<FishInfo, "hue">) => (f.hue ? { filter: `hue-rotate(${f.hue}deg) saturate(1.15)` } : undefined);

export const RARITY_COLOR: Record<string, string> = {
  "شائع": "#cbd5e1", "غير شائع": "#4ade80", "نادر": "#38bdf8", "ملحمي": "#c084fc", "أسطوري": "#fbbf24",
};

/** التعفن: 100% أول 6 ساعات ثم ينزل حتى 0% عند 48 ساعة (نفس معادلة الخادم). المبرّد يطيل المدة. */
export const FRESH_HOURS = 6;
export const ROT_HOURS = 48;
export function fishQuality(caughtAt: string | number | Date, coolerPower = 0, now = Date.now()) {
  const hours = (now - new Date(caughtAt).getTime()) / 3_600_000 / (1 + coolerPower / 100);
  return Math.max(0, Math.min(1, 1 - Math.max(0, hours - FRESH_HOURS) / (ROT_HOURS - FRESH_HOURS)));
}
/** متى تتعفن الدفعة تمامًا (ms) */
/** وقت بداية التعفن (نهاية الساعات الطازجة) */
export function freshUntil(caughtAt: string | number | Date, coolerPower = 0) {
  return new Date(caughtAt).getTime() + FRESH_HOURS * 3_600_000 * (1 + coolerPower / 100);
}

/** طزاجة السمك داخل شبكة سفينة عادت ولم تُستلم بعد (يبدأ العمر من لحظة امتلاء الشبكة). */
export function netFreshness(tripEndsAt: number, now = Date.now()) {
  return fishQuality(tripEndsAt, 0, now);
}

/** عدد السمك الثابت الذي تعود به السفينة في كل رحلة (قبل مكافأة الشبكة والطاقم).
 *  نفس المعادلة في الخادم public._fish_per_trip — المستوى 1 = 11 سمكة … المستوى 11 = 34 سمكة. */
export function fishPerTrip(tier: number) {
  return Math.round(9 * (1 + Math.max(1, tier) * 0.25));
}

export function rotsAt(caughtAt: string | number | Date, coolerPower = 0) {
  return new Date(caughtAt).getTime() + ROT_HOURS * 3_600_000 * (1 + coolerPower / 100);
}

/** Rolls a random haul (للعرض فقط — الصيد الحقيقي من الخادم). */
export function rollHaul(): { id: FishId; qty: number }[] {
  const f = SHIP_FISH[Math.floor(Math.random() * Math.min(10, SHIP_FISH.length))] ?? SHIP_FISH[0]!;
  return [{ id: f.id, qty: 1 + Math.floor(Math.random() * 6) }];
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

export type FishStock = Record<string, { qty: number; quality: number; oldest: string }>;

/** المخزون من الخادم مع نسبة الطزاجة — ويحذف السمك المتعفن تمامًا. */
export async function loadFishStock(): Promise<{ stock: FishStock; rotten: number; cooler: number } | null> {
  const { data, error } = await (supabase as unknown as { rpc: (f: string) => Promise<{ data: unknown; error: unknown }> }).rpc("my_fish_stock");
  if (error || !data) return null;
  return data as { stock: FishStock; rotten: number; cooler: number };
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

/** Deterministic hourly price curve for a fish (12 points, last = now) — احتياطي فقط قبل وصول أسعار الخادم. */
export function priceCurve(base: number, hours = 12) {
  const now = new Date();
  const pts: { label: string; price: number }[] = [];
  for (let i = hours - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 3600_000);
    const h = d.getHours();
    pts.push({ label: `${h % 12 || 12}\n${h < 12 ? "am" : "pm"}`, price: base });
  }
  return pts;
}
