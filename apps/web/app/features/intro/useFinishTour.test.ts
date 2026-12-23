// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { tourProfileUpdate } from "./useFinishTour";

describe("tourProfileUpdate", () => {
  it("marks the tour as seen and saves the picks as switches", () => {
    expect(
      tourProfileUpdate(
        { introsSeen: ["tax"], enabledPages: ["accounts", "budget", "mortgage"], country: "GB" },
        null,
        ["debt"],
        [],
      ),
    ).toEqual({ introsSeen: ["tax", "tour"], enabledPages: ["accounts", "budget", "debt"] });
  });

  it("going straight in also marks set-up as left, so switching the area off never brings it back", () => {
    const profile = { introsSeen: [], enabledPages: [], country: "GB" };
    expect(tourProfileUpdate(profile, null, ["splitCosts"], [], true).introsSeen).toEqual([
      "tour",
      "setup",
    ]);
  });

  it("with nothing picked leaves only the pages everyone has", () => {
    expect(
      tourProfileUpdate({ enabledPages: [], country: "GB" }, null, [], []).enabledPages,
    ).toEqual(["accounts", "budget", "savings"]);
  });
});
