import { describe, expect, it } from "vite-plus/test";
import { FEATURE_KEYS } from "./features.js";
import { HOME_EXTRA_CARDS, isExtraItem, openExtraCards } from "./home-extra-cards.js";
import { accountItemKey, isSectionItem } from "./home-layout-choices.js";
import { HomeLayout } from "./home-layout.js";

const features = [...FEATURE_KEYS];

describe("the cards a person can add to Home", () => {
  it("can each be saved in the mix, and none is a section's", () => {
    expect(HomeLayout.safeParse(HOME_EXTRA_CARDS.map((key) => ({ key }))).success).toBe(true);
    expect(HOME_EXTRA_CARDS.some(isSectionItem)).toBe(false);
  });

  it("knows one from a section, a chart or a key it does not have", () => {
    expect(
      ["billsAhead", accountItemKey("a"), "savings", "chart:pie", "later"].map(isExtraItem),
    ).toEqual([true, true, false, false, false]);
  });
});

describe("openExtraCards", () => {
  it("offers every card once every area is open and on", () => {
    expect(
      openExtraCards({
        features,
        enabledPages: ["pension", "invoicing", "tax", "splitCosts", "business"],
      }),
    ).toEqual([...HOME_EXTRA_CARDS]);
  });

  it("leaves out a card whose area is closed, or turned off by the person", () => {
    expect(openExtraCards({ features: ["budget"] })).toEqual(["leftOver", "breathingRoom"]);
    expect(openExtraCards({ features, enabledPages: [] })).not.toContain("workLog");
  });

  it("offers no card on UK tax to someone who lives elsewhere", () => {
    const cards = openExtraCards({ features, enabledPages: ["tax"], country: "IE" });
    expect(cards).not.toContain("taxPot");
    expect(cards).not.toContain("allowances");
    expect(cards).toContain("goals");
  });
});
