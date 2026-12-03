import { describe, expect, it } from "vitest";
import { isPublishedArtworkAccessAllowed, isSafeArtworkPath } from "@/lib/artwork-access";

describe("published artwork access", () => {
  it("allows an exact published path owned by its uploader", () => {
    expect(
      isPublishedArtworkAccessAllowed(
        "captain-1/ship-42.png",
        "captain-1/ship-42.png",
        "captain-1",
      ),
    ).toBe(true);
  });

  it("rejects paths that are not the published file", () => {
    expect(
      isPublishedArtworkAccessAllowed(
        "captain-1/private.png",
        "captain-1/ship-42.png",
        "captain-1",
      ),
    ).toBe(false);
  });

  it("rejects a published path outside the uploader folder", () => {
    expect(
      isPublishedArtworkAccessAllowed(
        "captain-2/ship-42.png",
        "captain-2/ship-42.png",
        "captain-1",
      ),
    ).toBe(false);
  });

  it("rejects unsafe storage paths", () => {
    expect(isSafeArtworkPath("captain-1/../private.png")).toBe(false);
    expect(isSafeArtworkPath("/captain-1/ship-42.png")).toBe(false);
  });
});