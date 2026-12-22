import { describe, expect, it } from "vite-plus/test";
import {
  PAGE_HELP_COPY,
  pageHelpCopy,
  SECTION_INTRO_COPY,
  SECTION_SWITCH_COPY,
  TOUR_AREA_COPY,
  tourAreaCopy,
  TOUR_COPY,
} from "./intro.js";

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

  it("the UK reads the UK words", () => {
    expect(tourAreaCopy("pay", true).tip).toBe("After tax, NI, pension and student loan");
    expect(tourAreaCopy("savings", true).heading).toBe("Check retirement against your own target");
    expect(pageHelpCopy("pay", true).points[0]).toBe(
      "See your take-home pay after tax, National Insurance, pension and student loan",
    );
  });

  it("elsewhere the Income and Savings words name no UK rule", () => {
    expect(tourAreaCopy("pay", false).tip).toBe("The figure your budget starts from");
    expect(tourAreaCopy("savings", false).heading).toBe("See how your savings could grow");
    expect(pageHelpCopy("pay", false).points[0]).toBe(
      "Enter your monthly take-home pay in Profile",
    );
    for (const area of ["pay", "savings"] as const) {
      expect(JSON.stringify(tourAreaCopy(area, false))).not.toMatch(UK_WORDS);
    }
    expect(JSON.stringify(pageHelpCopy("pay", false))).not.toMatch(UK_WORDS);
  });

  it("an area with nothing UK in it reads the same everywhere", () => {
    expect(tourAreaCopy("budget", false).heading).toBe("Your month, added up");
    expect(tourAreaCopy("budget", true).heading).toBe("Your month, added up");
  });
});
