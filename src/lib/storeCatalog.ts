/**
 * storeCatalog.ts — منتجات المتجر (غير السفن): 50 منتجًا + 3 منتجات لمعة.
 * نفس القائمة موجودة في جدول store_items على الخادم، والخادم وحده يحدد السعر ويخصم.
 * لتعديل سعر أو اسم: عدّل src/data/store.json وأعد تشغيل جزء store_items من ملف 0006 (أو 0007 للمعة).
 */
import storeData from "@/data/store.json";

export type StoreCategory = "weapon" | "armor" | "crew" | "net" | "cooler" | "gems" | "shine";
export type GearSlot = "weapon" | "armor" | "net" | "cooler" | "shine";
export type CrewRole = "speed" | "luck" | "thief" | "guard" | "repair";

export type StoreItem = {
  id: string;
  category: StoreCategory;
  name: string;
  desc: string;
  price: number;
  currency: "coin" | "gem";
  /** قوة التأثير: ضرر إضافي، نسبة تقليل ضرر، نسبة صيد إضافية، ... */
  power: number;
  /** مدة الطاقم بالساعات (0 = فوري) */
  hours: number;
  /** عدد الجواهر في باقات الجواهر */
  gems: number;
  role: string;
  sort: number;
  art: string;
};

export const STORE_ITEMS = storeData as StoreItem[];

export const CATEGORY_LABEL: Record<StoreCategory, string> = {
  weapon: "الأسلحة",
  armor: "الدروع",
  crew: "الطاقم",
  net: "شباك الصيد",
  cooler: "المبرّدات",
  gems: "الجواهر",
  shine: "لمعة السفن",
};

export const SLOT_LABEL: Record<GearSlot, string> = {
  weapon: "السلاح النشط",
  armor: "الدرع النشط",
  net: "الشبكة النشطة",
  cooler: "المبرّد النشط",
  shine: "اللمعة النشطة",
};

export const GEAR_SLOTS: GearSlot[] = ["weapon", "armor", "net", "cooler", "shine"];

export const itemsOf = (category: StoreCategory) => STORE_ITEMS.filter((i) => i.category === category).sort((a, b) => a.sort - b.sort);
export const itemById = (id: string | null | undefined) => STORE_ITEMS.find((i) => i.id === id);
export const isGear = (c: StoreCategory): c is GearSlot => c === "weapon" || c === "armor" || c === "net" || c === "cooler" || c === "shine";

/** الطاقم الذي يمكن إرساله لمحيط قبطان آخر. */
export const CREW_FOR_OTHERS: CrewRole[] = ["guard", "repair"];

export const ROLE_ICON: Record<string, string> = {
  speed: "⛵", luck: "🍀", thief: "🗝️", guard: "🛡️", repair: "🔧",
};
