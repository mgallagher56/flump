import { FEATURE_KEYS, PAGE_KEYS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import enCommon from "../../../../public/locales/en/common.json";
import { articleItems, guideItems, placeItems } from "./searchItems";
import type { SearchFacts } from "./searchItems";

const LABELS: Record<string, string> = enCommon;
const label = (key: string) => LABELS[key] ?? `missing: ${key}`;
const everything: SearchFacts = {
  enabledPages: [...PAGE_KEYS],
  features: [...FEATURE_KEYS],
  country: "GB",
  business: false,
  hasBusiness: false,
  isExample: false,
};

const ids = (facts: SearchFacts) => articleItems(facts).map(({ key }) => key);

describe("searchItems", () => {
  const places = placeItems(everything, label);
  const inBusiness = placeItems({ ...everything, business: true, hasBusiness: true }, label);

  it("names every page and gives each one everyday words", () => {
    expect(places.map(({ title }) => title).filter((title) => title.startsWith("missing"))).toEqual(
      [],
    );
    expect(
      [...places, ...inBusiness].flatMap(({ key, line, words }) =>
        line || words?.trim() ? [] : [key],
      ),
    ).toEqual([]);
  });

  it("lists no page twice", () => {
    const paths = places.map(({ path }) => path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("leaves out what is closed, and what only the UK has, for somebody elsewhere", () => {
    const paths = placeItems({ ...everything, features: ["budget"] }, label).map(
      ({ path }) => path,
    );
    expect(paths).toContain("/app/budget");
    expect(paths.filter((path) => /plan|household|connect-ai|\/tools/.test(path))).toEqual([]);
    expect(guideItems({ ...everything, country: "IE" }, label)).toEqual([]);
  });

  it("keeps the everyday words of an area left with one page", () => {
    const left = placeItems({ ...everything, enabledPages: ["budget"] }, label);
    expect(left.find(({ path }) => path === "/app/mortgage-estimates")?.words).toMatch(
      /stamp duty/,
    );
  });

  it("in an example has only what an example opens", () => {
    const example = { ...everything, isExample: true };
    const paths = [...placeItems(example, label), ...articleItems(example)].map(({ path }) => path);
    expect(paths).toContain("/app/budget");
    expect(paths).toContain("/app/connect-ai");
    expect(paths.filter((path) => /settings|profile|onboarding/.test(path))).toEqual([]);
  });

  it("has only articles with steps for the website app, in areas open to the person", () => {
    expect(ids(everything)).toContain("close-an-account");
    expect(ids({ ...everything, features: ["helpCentre"] })).not.toContain("close-an-account");
    expect(ids(everything)).not.toContain("use-app-lock");
  });
});
