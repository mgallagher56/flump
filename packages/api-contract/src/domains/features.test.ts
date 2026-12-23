import { describe, expect, it } from "vite-plus/test";
import { allRoutes, findRoute } from "../manifest.js";
import {
  AddFeatureReviewRequest,
  AdminFeatureListResponse,
  FEATURE_KEYS,
  FEATURE_NAME,
  FeatureListResponse,
  isFeatureKey,
  PublicFeatureListResponse,
} from "./features.js";

describe("rollout flag keys", () => {
  it("names every area once, with no two areas sharing a name", () => {
    const names = FEATURE_KEYS.map((key) => FEATURE_NAME[key]);
    expect(names.every((name) => name.length > 0)).toBe(true);
    expect(new Set(names).size).toBe(FEATURE_KEYS.length);
  });

  it("are known keys and nothing else", () => {
    expect(isFeatureKey("budget")).toBe(true);
    expect(isFeatureKey("selfAssessment")).toBe(true);
    expect(isFeatureKey("Budget")).toBe(false);
    expect(isFeatureKey("")).toBe(false);
    expect(isFeatureKey(undefined)).toBe(false);
    expect(new Set(FEATURE_KEYS).size).toBe(FEATURE_KEYS.length);
  });

  it("GET /features and GET /features/public drop unknown area keys while rejecting malformed shapes", () => {
    expect(FeatureListResponse.safeParse({ features: ["pay", "budget"] }).success).toBe(true);
    expect(FeatureListResponse.parse({ features: ["pay", "futureArea", "budget"] })).toEqual({
      features: ["pay", "budget"],
    });
    expect(FeatureListResponse.parse({ features: ["nope"] })).toEqual({ features: [] });
    expect(FeatureListResponse.safeParse({ features: [123] }).success).toBe(false);
    expect(FeatureListResponse.safeParse({ features: [], extra: 1 }).success).toBe(false);

    expect(
      PublicFeatureListResponse.parse({ features: ["plus", "unreleasedArea", "pay"] }),
    ).toEqual({
      features: ["plus", "pay"],
    });
    expect(PublicFeatureListResponse.safeParse({ features: [null] }).success).toBe(false);
    expect(PublicFeatureListResponse.safeParse({ features: [], extra: 1 }).success).toBe(false);
  });

  it("GET /features/admin drops entries with unknown area keys and rejects invalid states", () => {
    const knownEntry = {
      key: "pay",
      state: "on",
      defaultState: "on",
      saved: false,
      updatedAt: null,
      reviews: [],
    };
    const futureEntry = {
      ...knownEntry,
      key: "futureArea",
    };
    expect(AdminFeatureListResponse.parse({ features: [knownEntry, futureEntry] })).toEqual({
      features: [knownEntry],
    });
    expect(
      AdminFeatureListResponse.safeParse({
        features: [{ ...knownEntry, state: "invalid" }],
      }).success,
    ).toBe(false);
    expect(
      AdminFeatureListResponse.safeParse({
        features: [{ ...knownEntry, key: 123 }],
      }).success,
    ).toBe(false);
  });
});

const tagged = (method: string, path: string) => findRoute(method, path)?.feature;

describe("routes tagged with a rollout flag", () => {
  it("gate an area's own writes and area-only reads", () => {
    expect(tagged("POST", "budget-entries")).toBe("budget");
    expect(tagged("PATCH", "tax-records/:id")).toBe("selfAssessment");
    expect(tagged("GET", "tax-records/:id/receipt")).toBe("selfAssessment");
    expect(tagged("GET", "invoices")).toBe("workLog");
    expect(tagged("PUT", "retirement-plan")).toBe("retirement");
    expect(tagged("POST", "accounts/mortgage-with-property")).toBe("mortgage");
  });

  it("leave shared reads open, so one area off never breaks another page", () => {
    // The web completes the workspace from these lists, onboarding reads budget lines, and the
    // phone's account detail reads goals and the retirement plan.
    for (const [method, path] of [
      ["GET", "budget-entries"],
      ["GET", "tax-records"],
      ["GET", "retirement-plan"],
      ["GET", "workspace"],
      ["GET", "accounts"],
      ["GET", "features"],
      ["GET", "user-profile"],
      // The home form saves a property too, with or without a mortgage on it.
      ["POST", "accounts/home-pair"],
      ["POST", "accounts/home-pair/delete"],
    ] as const) {
      expect(findRoute(method, path), `${method} ${path} exists`).toBeDefined();
      expect(tagged(method, path), `${method} ${path}`).toBeUndefined();
    }
  });

  it("only ever name known keys", () => {
    for (const route of allRoutes) {
      if (route.feature !== undefined) {
        expect(isFeatureKey(route.feature), route.id).toBe(true);
      }
    }
  });
});

describe("AddFeatureReviewRequest", () => {
  it("saves what was typed without the spaces around it", () => {
    const typed = {
      step: "copy",
      checkedBy: " Sam ",
      checkedOn: "2026-12-20",
      link: " https://example.test/doc ",
      note: " Read twice ",
    };
    expect(AddFeatureReviewRequest.parse(typed)).toEqual({
      step: "copy",
      checkedBy: "Sam",
      checkedOn: "2026-12-20",
      link: "https://example.test/doc",
      note: "Read twice",
    });
    // Only spaces is no name at all.
    expect(AddFeatureReviewRequest.safeParse({ ...typed, checkedBy: "  " }).success).toBe(false);
  });
});
