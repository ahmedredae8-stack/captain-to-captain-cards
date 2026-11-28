import shipsData from "@/data/ships.json";

/** ships.json is the single source of truth for every ship: names, tiers, trips, fish, weapons, shields. */
export type CatalogFish = { name_ar: string; rarity_ar: string };
export type CatalogShip = {
  id: string;
  name_ar: string;
  file: string;
  tier: number;
  class: string;
  class_ar: string;
  weapons: string[];
  weapon_slots: number;
  shield_max: number;
  fishing: { trip_minutes: number; fish: CatalogFish[] };
};
export const SHIP_DATA = shipsData as unknown as { rarity_order_ar: string[]; ships: CatalogShip[] };
export const RARITY_ORDER = SHIP_DATA.rarity_order_ar;

export type ShipPose = "idle" | "cast" | "submerged" | "haul";

export type FleetShip = {
  id: number;
  code: string;
  name: string;
  fish: string[];
  tripSeconds: number;
  source: "store" | "tribe";
  /** Transparent copy used on the sea. */
  hull: string;
  /** Original store photo. */
  photo: string;
  price: number;
  currency: "coin" | "gem";
  data: CatalogShip;
};

/** Default price ladder by tier (admin overrides still win). Each step costs more than the last. */
export function shipPrice(tier: number, index: number): number {
  if (tier >= 5) return 20 + (tier - 5) * 30 + index * 5; // gems
  const ladder = [0, 0, 20_000, 42_000, 75_000];
  const base = ladder[tier] ?? 100_000;
  if (tier === 1 && index === 0) return 0; // free starter ship
  return base + index * (tier === 1 ? 1_000 : 2_000);
}

const base = (file: string) => file.split("/").pop()!.replace(/\.[a-z]+$/i, "");

const resolveShipPath = (file: string) => {
  if (!file) return "/ships/sample_fishing_boat.png";
  if (file.startsWith("/")) return file;
  if (file.startsWith("tier-") || file.includes("tier-")) return `/ships/${file}`;
  if (file.startsWith("ships/")) return `/${file}`;
  return `/ships/sea/${base(file)}.png`;
};

export const fleetCatalog: FleetShip[] = SHIP_DATA.ships.map((s, i) => {
  const p = resolveShipPath(s.file);
  return {
    id: i + 1,
    code: s.id,
    name: s.name_ar,
    fish: s.fishing?.fish ? s.fishing.fish.map((f) => f.name_ar) : ["سردين"],
    tripSeconds: (s.fishing?.trip_minutes ?? 20) * 60,
    source: "store",
    hull: p,
    photo: p,
    price: shipPrice(s.tier, i),
    currency: s.tier >= 5 ? "gem" : "coin",
    data: s,
  };
});

export const hulls = fleetCatalog.map((s) => s.hull);
export const starterShip = fleetCatalog[0]!;

export const WEAPON_AR: Record<string, string> = {
  cannon: "المدفع",
  mortar: "الهاون",
  missile: "الصواريخ",
  torpedo: "الطوربيد",
  fire_barrel: "الجمرة",
  frost_shell: "الصقيع",
  harpoon: "الحربة",
  sun: "شمس الليل",
};

export function tripLabel(sec: number): string {
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} دقيقة`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} س و ${m} د` : `${h} ساعات`;
}
