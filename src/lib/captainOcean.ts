import { fleetCatalog } from "@/lib/fleetCatalog";
import { getSeaWorld } from "@/lib/seaWorld";

export const ACTIVE_BERTHS = 3;
const DEFAULT_SHIP_ID = fleetCatalog[0]?.id ?? 1;
const warmedImages = new Map<string, HTMLImageElement>();

/** Normalize public captain data to the three berths used by the home sea. */
export function activeFleetIds(value: unknown): number[] {
  const saved = Array.isArray(value) ? value : [];
  return Array.from({ length: ACTIVE_BERTHS }, (_, index) => {
    const id = saved[index];
    return typeof id === "number" && Number.isInteger(id) && id > 0 ? id : DEFAULT_SHIP_ID;
  });
}

/** The current harbor equips one vessel across all three fishing berths. */
export function fleetForShip(shipId: number): number[] {
  const safeId = Number.isInteger(shipId) && shipId > 0 ? shipId : DEFAULT_SHIP_ID;
  return Array.from({ length: ACTIVE_BERTHS }, () => safeId);
}

/** Warm the world preview and known hulls before the visitor opens the ocean. */
export function preloadCaptainOcean(profile: { sea_world?: string | null; active_fleet?: number[] | null }) {
  if (typeof window === "undefined") return;
  const world = getSeaWorld(profile.sea_world);
  const ids = activeFleetIds(profile.active_fleet);
  const sources = [
    world.thumb,
    ...ids.map((id) => fleetCatalog.find((ship) => ship.id === id)?.hull).filter((src): src is string => Boolean(src)),
  ];

  for (const src of sources) {
    if (warmedImages.has(src)) continue;
    const image = new Image();
    image.decoding = "async";
    image.src = src;
    warmedImages.set(src, image);
  }
}