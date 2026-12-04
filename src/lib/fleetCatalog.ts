import shipsData from "@/data/ships.json";

export const RARITY_ORDER = shipsData.rarity_order_ar;

export interface FleetShip {
  id: number;
  code: string;
  name: string;
  photo: string;
  hull: string;
  price: number;
  currency: "coin" | "gem";
  upgradeGems: number;
  nextCode?: string | undefined;
  tier: number;
  isBoss?: boolean;
  tripSeconds: number;
  weaponSlots: number;
  shieldMax: number;
  weapons: string[];
  fish: { name_ar: string; rarity_ar: string }[];
  data: any;
}

export const hulls = [
  "/__l5e/assets-v1/0cfc7ceb-5e48-4cb3-af13-cff3be5048d0/hull-1.png",
  "/__l5e/assets-v1/e4f55301-447a-42c2-b9cf-1e96a41f62b1/hull-2.png",
  "/__l5e/assets-v1/151ae2dc-f7e9-4e76-8803-128a3951f2ce/hull-3.png",
  "/__l5e/assets-v1/ef7f2621-e350-48e8-9aa1-8ea846fa51e9/hull-4.png",
  "/__l5e/assets-v1/8d35f65a-0ae7-4e36-b51f-506eb62804b4/hull-5.png",
  "/__l5e/assets-v1/bc606c4b-be8a-4933-bb02-6cbf2a3f0dbd/hull-6.png",
];

export const WEAPON_AR: Record<string, string> = {
  harpoon: "رمح الصيد",
  cannon: "مدفع بحري",
  mortar: "هاون الأعماق",
  missile: "صاروخ موجه",
  frost_shell: "قذيفة جليدية",
  fire_barrel: "برميل ناري",
  torpedo: "طوربيد مدمر",
};

/**
 * الترتيب في ships.json هو ترتيب المتجر وسوق السفن والأسعار:
 * السفينة 1 بكل المستويات (1→10) ثم السفينة 2 بكل المستويات... والزعماء في الآخر.
 * next_id = نفس السفينة في المستوى التالي (مسار الترقية بالجواهر).
 */
export const fleetCatalog: FleetShip[] = (shipsData.ships || []).map((s: any, i: number) => {
  return {
    id: s.catalog_id || i + 1,
    code: s.id,
    name: s.name_ar,
    photo: `/ships/${s.file}`,
    hull: `/ships/${s.file}`,
    price: s.price_gold || (i === 0 ? 0 : 5000 * s.tier),
    currency: "coin",
    upgradeGems: s.upgrade_gems || 5 * s.tier,
    nextCode: s.next_id || undefined,
    tier: s.tier,
    isBoss: Boolean(s.is_boss),
    tripSeconds: (s.fishing?.trip_minutes || 2) * 60,
    weaponSlots: s.weapon_slots || 1,
    shieldMax: s.shield_max || 0,
    weapons: s.weapons || ["cannon"],
    fish: s.fishing?.fish || [],
    data: s,
  };
});

export function tripLabel(seconds: number): string {
  if (seconds < 60) return `${seconds} ث`;
  const m = Math.round(seconds / 60);
  return `${m} د`;
}

export type ShipPose = "idle" | "sail" | "fish" | "attack" | "cast" | "submerged" | "haul";

const ACTIVE_SHIP_KEY = "c2c_active_ship";

export function getEquippedShipCode(): string {
  try {
    return localStorage.getItem(ACTIVE_SHIP_KEY) || fleetCatalog[0]?.code || "T01_01";
  } catch {
    return "T01_01";
  }
}

export function setEquippedShipCode(code: string) {
  try {
    localStorage.setItem(ACTIVE_SHIP_KEY, code);
    window.dispatchEvent(new CustomEvent("tos:active-ship-changed", { detail: { code } }));
  } catch {}
}

export function getEquippedShip(): FleetShip {
  const code = getEquippedShipCode();
  return fleetCatalog.find((s) => s.code === code) || fleetCatalog[0]!;
}
