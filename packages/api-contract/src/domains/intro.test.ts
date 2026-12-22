import { describe, expect, it } from "vite-plus/test";
import {
  INTRO_KEYS,
  isIntroKey,
  PAGE_HELP_COPY,
  pageHelpCopy,
  SECTION_INTRO_COPY,
  SECTION_SWITCH_COPY,
  TOUR_AREA_COPY,
  tourAreaCopy,
  TOUR_COPY,
} from "./intro.js";
import { UpdateProfileRequest } from "./profile.js";

const updateAccepts = (introsSeen: unknown) =>
  UpdateProfileRequest.safeParse({ introsSeen }).success;

describe("intro keys", () => {
  it("are the tour and one per optional section", () => {
    expect(INTRO_KEYS).toEqual(["tour", "tax", "mortgage", "landlord", "invoicing"]);
  });

  it("isIntroKey accepts only known keys", () => {
    expect(isIntroKey("tour")).toBe(true);
    expect(isIntroKey("landlord")).toBe(true);
    expect(isIntroKey("budget")).toBe(false);
    expect(isIntroKey(1)).toBe(false);
  });

  it("the profile update takes known intros, each once", () => {
    expect(updateAccepts([])).toBe(true);
    expect(updateAccepts(["tour", "tax", "mortgage", "landlord", "invoicing"])).toBe(true);
    expect(updateAccepts(["tour", "tour"])).toBe(false);
    expect(updateAccepts(["welcome"])).toBe(false);
    expect(updateAccepts(null)).toBe(false);
  });
});

describe("intro copy", () => {
  it("counts the open areas in words", () => {
    expect(TOUR_COPY.areaCount(5)).toBe("Five areas");
    expect(TOUR_COPY.areaCount(1)).toBe("One area");
    expect(TOUR_COPY.areaCount(2)).toBe("Two areas");
    expect(TOUR_COPY.stepOf(2, 7)).toBe("Step 2 of 7");
  });

  it("names the savings area as Savings and retirement", () => {
    expect(TOUR_AREA_COPY.savings.area).toBe("Savings and retirement");
  });

  it("has no em dashes, ampersands or exclamation marks", () => {
    const strings = JSON.stringify([
      TOUR_COPY,
      TOUR_AREA_COPY,
      SECTION_SWITCH_COPY,
      SECTION_INTRO_COPY,
      PAGE_HELP_COPY,
    ]);
    expect(strings).not.toMatch(/[—&!]/);
  });
});

describe("intro copy by country", () => {
  const UK_WORDS = /\btax\b|student loan|\bISA\b|salary|National Insurance/iu;

  it("the UK reads the shared copy", () => {
    expect(tourAreaCopy("pay", true)).toBe(TOUR_AREA_COPY.pay);
    expect(pageHelpCopy("pay", true)).toBe(PAGE_HELP_COPY.pay);
  });

  it("elsewhere the Income and Savings words name no UK rule", () => {
    for (const area of ["pay", "savings"] as const) {
      const copy = tourAreaCopy(area, false);
      expect(copy).not.toBe(TOUR_AREA_COPY[area]);
      expect(JSON.stringify(copy)).not.toMatch(UK_WORDS);
    }
    expect(JSON.stringify(pageHelpCopy("pay", false))).not.toMatch(UK_WORDS);
  });

  it("an area with nothing UK in it reads the same everywhere", () => {
    expect(tourAreaCopy("budget", false)).toBe(TOUR_AREA_COPY.budget);
  });
});
