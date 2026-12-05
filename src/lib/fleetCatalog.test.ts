import { describe, expect, it } from "vitest";
import { fleetCatalog } from "./fleetCatalog";

describe("ship price ladder", () => {
  it("never makes a higher-tier coin ship cheaper than a lower-tier one", () => {
    const coin = fleetCatalog.filter((s) => s.currency === "coin");
    for (let i = 1; i < coin.length; i++) {
      if (coin[i]!.data.tier > coin[i - 1]!.data.tier) {
        expect(coin[i]!.price).toBeGreaterThan(coin[i - 1]!.price);
      }
    }
  });

  it("buys ships with coins and upgrades them with gems", () => {
    for (const ship of fleetCatalog) {
      expect(ship.currency).toBe("coin");
      expect(ship.upgradeGems).toBeGreaterThan(0);
    }
  });
});
