import { FEATURE_KEYS } from "@flump/api-contract";
import { PAGE_WORDS } from "@flump/copy/help/appSearch";
import { createSearch } from "@flump/copy/help/search";
import { placesAt, searchPlaces } from "./searchPlaces";
import type { SearchFacts } from "./searchPlaces";
import { TOOL_ITEMS } from "./toolItems";

const EVERYTHING: SearchFacts = { features: null, enabledPages: null, household: true };
const titles = (facts: Partial<SearchFacts> = {}) =>
  searchPlaces({ ...EVERYTHING, ...facts }).map(({ title }) => title);
const first = (typed: string) =>
  createSearch(searchPlaces(EVERYTHING), ({ title, words, line, under, weight }) => ({
    title,
    words,
    weight,
    answer: line ?? under,
  }))(typed)[0]?.key;

describe("searchPlaces", () => {
  it("has everyday words for every page and setting", () => {
    const tools = new Set<string>(TOOL_ITEMS.map(({ slug }) => slug));
    const wordless = searchPlaces(EVERYTHING)
      .map(({ key }) => key)
      .filter((key) => !tools.has(key) && !PAGE_WORDS[key]);
    expect(wordless).toEqual([]);
  });

  it("names each place once", () => {
    const keys = searchPlaces(EVERYTHING).map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("leaves out what is not open to the person", () => {
    expect(titles({ features: ["budget"] })).toContain("Budget");
    expect(titles({ features: ["budget"] })).not.toContain("Connect AI");
    expect(titles({ features: ["budget"] })).not.toContain("Monthly check-in");
    expect(titles({ features: ["budget"] })).not.toContain("Pensions and income above £100,000");
    expect(titles({ household: false })).not.toContain("Household");
    expect(titles({ features: ["budget"] })).not.toContain("Plan");
    expect(titles({ features: ["plus"] })).toContain("Plan");
  });

  it("finds Business, which More leaves to the switch once there is one", () => {
    const facts = { features: FEATURE_KEYS, enabledPages: ["business"] };
    expect(titles(facts)).toContain("Business");
    expect(titles({ ...facts, features: ["budget"] })).not.toContain("Business");
  });

  it("leaves out what is switched off, and what is only for the UK abroad", () => {
    expect(titles({ enabledPages: ["budget"] })).not.toContain("Savings");
    expect(titles({ enabledPages: ["savings"] })).toContain("Savings");
    const abroad = titles({ country: "IE" });
    expect(abroad).not.toContain("Pension");
    expect(abroad).not.toContain("Pensions and income above £100,000");
  });

  it.each([
    ["salary", "takeHome"],
    ["pay", "takeHome"],
    ["tax", "takeHome"],
    ["mortgage", "mortgage"],
    ["isa", "savings"],
    ["pension", "pension"],
    ["password", "security"],
    ["pay rise", "uk-pay-rise-take-home-calculator"],
    ["student loan", "uk-student-loan-overpay-or-invest-calculator"],
    ["credit card", "debt"],
    ["house", "mortgage"],
    ["face id", "security"],
    ["dark mode", "phone"],
    ["export", "data"],
    ["subscription", "budget"],
  ])("finds the right place first for %s", (typed, key) => {
    expect(first(typed)).toBe(key);
  });
});

describe("placesAt", () => {
  it("turns the addresses a person was at into places, once each", () => {
    const places = searchPlaces(EVERYTHING);
    const at = placesAt(places, [
      "/search",
      "/more",
      "/pay",
      "/settings/data",
      "/page/debt",
      "/debt",
      "/calculators/uk-pay-rise-take-home-calculator",
      "/accounts/an-account-id",
      "/accounts",
      "/page/whatYouUse",
      "/profile",
    ]);
    expect(at.map(({ key }) => key)).toEqual([
      "takeHome",
      "data",
      "debt",
      "uk-pay-rise-take-home-calculator",
      "accounts",
      "whatYouUse",
      "profile",
    ]);
  });

  it.each([
    ["/", "home"],
    ["/imports", "imports"],
    ["/plan-a-change", "plans"],
    ["/split-costs", "splitCosts"],
    ["/business", "business"],
  ])("knows %s as a page with an address of its own", (path, key) => {
    const places = searchPlaces({
      ...EVERYTHING,
      features: FEATURE_KEYS,
      enabledPages: ["budget", "splitCosts", "business"],
    });
    expect(placesAt(places, [path]).map((place) => place.key)).toEqual([key]);
  });
});
