// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { tourProfileUpdate } from "./useFinishTour";

describe("tourProfileUpdate", () => {
  it("Skip saves the tour as seen and nothing else", () => {
    expect(tourProfileUpdate({ introsSeen: ["tax"], enabledPages: ["accounts"] }, null)).toEqual({
      introsSeen: ["tax", "tour"],
    });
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
