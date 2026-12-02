import { describe, expect, it } from "vitest";
import { activeFleetIds, fleetForShip } from "./captainOcean";

describe("captain ocean fleet", () => {
  it("keeps the captain's saved three ships in berth order", () => {
    expect(activeFleetIds([7, 2, 14])).toEqual([7, 2, 14]);
  });

  it("fills missing or invalid berths with the first catalog ship", () => {
    expect(activeFleetIds([5, null, "8"])).toEqual([5, 1, 1]);
  });

  it("matches the harbor's one-equipped-ship-across-three-berths behavior", () => {
    expect(fleetForShip(6)).toEqual([6, 6, 6]);
  });
});