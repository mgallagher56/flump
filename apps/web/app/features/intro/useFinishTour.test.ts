// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { tourProfileUpdate } from "./useFinishTour";

describe("tourProfileUpdate", () => {
  it("Skip saves the tour as seen and every switch off, the screen's starting state", () => {
    // A new profile is stored with the default list, which holds "mortgage" (user-profile.service).
    expect(
      tourProfileUpdate(
        { introsSeen: ["tax"], enabledPages: ["accounts", "mortgage", "tax"] },
        null,
      ),
    ).toEqual({ introsSeen: ["tax", "tour"], enabledPages: ["accounts"] });
  });

  it("Skip saves the same as Start with nothing chosen", () => {
    const profile = { introsSeen: [], enabledPages: ["accounts", "budget", "mortgage"] };
    expect(tourProfileUpdate(profile, null)).toEqual(tourProfileUpdate(profile, {}));
  });

  it("Start keeps the other pages and sets each switch as chosen", () => {
    expect(
      tourProfileUpdate(
        { introsSeen: [], enabledPages: ["accounts", "budget", "mortgage"] },
        { tax: true, mortgage: false },
      ),
    ).toEqual({ introsSeen: ["tour"], enabledPages: ["accounts", "budget", "tax"] });
  });

  it("an empty list reads as the defaults, less the switches, before the chosen ones", () => {
    expect(tourProfileUpdate({ enabledPages: [] }, { invoicing: true })).toEqual({
      introsSeen: ["tour"],
      enabledPages: ["accounts", "budget", "debt", "savings", "pension", "invoicing"],
    });
  });
});
