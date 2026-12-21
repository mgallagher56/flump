import { describe, expect, it } from "vite-plus/test";
import { LEARN_SLUGS } from "./learnGuides";
import { isLearnGuideSlug } from "./learnSlugs";

describe("isLearnGuideSlug", () => {
  it("is true for every guide's slug", () => {
    for (const slug of LEARN_SLUGS) {
      expect([slug, isLearnGuideSlug(slug)]).toEqual([slug, true]);
    }
  });

  it("is false for anything else, even when shaped like a slug", () => {
    expect(isLearnGuideSlug("not-a-guide")).toBe(false);
    expect(isLearnGuideSlug("Understanding-Debt")).toBe(false);
    expect(isLearnGuideSlug("")).toBe(false);
  });

  it("holds the same slugs as LEARN_SLUGS, no more", () => {
    const known = ["extra-guide", ...LEARN_SLUGS].filter((slug) => isLearnGuideSlug(slug));
    expect(known).toEqual([...LEARN_SLUGS]);
  });
});
