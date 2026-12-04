import { describe, expect, it } from "vitest";
import { itemsOf } from "@/lib/storeCatalog";

describe("store battle weapons", () => {
  it("only lists the seven weapons with live battle projectiles", () => {
    expect(itemsOf("weapon").map((item) => item.id)).toEqual([
      "weapon-harpoon",
      "weapon-cannon",
      "weapon-mortar",
      "weapon-missile",
      "weapon-fire_barrel",
      "weapon-frost_shell",
      "weapon-torpedo",
    ]);
  });
});