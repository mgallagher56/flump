// @vitest-environment node
import type { FeatureKey } from "@flump/api-contract";
import { RouterContextProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("~/utils/auth.server", () => ({ getAuthSession: vi.fn() }));
vi.mock("./root-features.server", () => ({ loadRootFeatures: vi.fn() }));
vi.mock("./root-profile.server", () => ({ loadRootProfile: vi.fn() }));

import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { getAuthSession } from "~/utils/auth.server";
import { areaGate, areaOfPath } from "./area-gate.server";
import { loadRootFeatures } from "./root-features.server";
import { loadRootProfile } from "./root-profile.server";

describe("areaOfPath", () => {
  it.each([
    ["/app/budget", "budget"],
    ["/app/take-home", "pay"],
    // The router matches any letter case and escapes, so the gate must too.
    ["/app/Clear-View", "clearView"],
    ["/app/clear%2Dview", "clearView"],
    ["/app/Budget/%E0", "budget"],
    ["/app/mortgage", "mortgage"],
    ["/app/mortgage-estimates", "mortgageEstimates"],
    ["/app/accounts", "accountsList"],
    ["/app/accounts/history", "netWorthHistory"],
    ["/app/accounts/abc", "accountsList"],
    ["/app/self-assessment/self-employment", "selfAssessment"],
    ["/app/invoicing", "workLog"],
    ["/app/accounts/your-year", "yourYear"],
    ["/app/split-costs", "splitCosts"],
    ["/app/split-costs/abc", "splitCosts"],
    ["/app/plan-a-change", "plans"],
    ["/app/plan-a-change/new", "plans"],
    ["/app/plan-a-change/abc", "plans"],
    ["/app/business", "business"],
    ["/app/clear-view", "clearView"],
    ["/tools/stamp-duty", "calculators"],
    ["/household/join", "household"],
    ["/plus/join", "plusForTwo"],
    ["/view/join", "viewAccess"],
    ["/connect-app/approve", "connectAi"],
    ["/app/view-access/give", "viewAccess"],
    ["/business/join", "business"],
    ["/app/plus", "plus"],
    ["/app/plus/return", "plus"],
  ])("%s belongs to %s", (path, area) => {
    expect(areaOfPath(path)).toBe(area);
  });

  // Every area page, by its bare address.
  const PAGES: ReadonlyArray<readonly [string, FeatureKey]> = [
    ["/app/accounts/history", "netWorthHistory"],
    ["/app/accounts/your-year", "yourYear"],
    ["/app/accounts", "accountsList"],
    ["/app/budget", "budget"],
    ["/app/split-costs", "splitCosts"],
    ["/app/plan-a-change", "plans"],
    ["/app/business", "business"],
    ["/app/take-home", "pay"],
    ["/app/savings", "savings"],
    ["/app/pension", "pension"],
    ["/app/retirement", "retirement"],
    ["/app/debt", "debt"],
    ["/app/mortgage-estimates", "mortgageEstimates"],
    ["/app/mortgage", "mortgage"],
    ["/app/self-assessment", "selfAssessment"],
    ["/app/invoicing", "workLog"],
    ["/app/imports", "imports"],
    ["/app/plus", "plus"],
    ["/tools", "calculators"],
    ["/household/join", "household"],
    ["/plus/join", "plusForTwo"],
    ["/view/join", "viewAccess"],
    ["/connect-app/approve", "connectAi"],
    ["/app/view-access/give", "viewAccess"],
    ["/business/join", "business"],
  ];

  it.each(PAGES)("%s, with or without a closing slash, belongs to %s", (path, area) => {
    expect(areaOfPath(path)).toBe(area);
    expect(areaOfPath(`${path}/`)).toBe(area);
  });

  it.each(PAGES)("an address that only contains %s belongs to no area", (path) => {
    expect(areaOfPath(`/help${path}`)).toBeUndefined();
  });

  it.each([
    "/",
    "/app/settings",
    "/app/profile",
    "/app/onboarding",
    "/app/budgeting",
    "/app/plusses",
    // Routes with a loader and no page: a refusal here would reach the browser as raw JSON.
    "/app/forecast",
    // The secret leaves the address first; the page it goes on to is checked.
    "/household/join/abc",
    "/plus/join/abc",
    "/view/join/abc",
    "/connect-app",
    // A viewer can see who shares with them, and leave, while the area is off.
    "/view",
    "/view/abc",
    "/business/join/abc",
    "/app/tax",
    "/app/tax/receipts/abc",
    "/app/business/receipts/abc",
    "/app/business/year-pack",
  ])("%s belongs to no area", (path) => {
    expect(areaOfPath(path)).toBeUndefined();
  });
});

const readFrameData = vi.fn(async (): Promise<{ businessName?: string }> => ({}));

/** Runs the gate for one page load: what it threw, if anything, and whether the page went ahead. */
async function runGate(path: string, method = "GET") {
  const next = vi.fn(async () => new Response("page"));
  const url = new URL(`https://localhost${path}`);
  let thrown: unknown;
  try {
    await areaGate(readFrameData)(
      {
        request: new Request(url, { method }),
        url,
        params: {},
        pattern: url.pathname,
        context: new RouterContextProvider(),
      },
      next,
    );
  } catch (error) {
    thrown = error;
  }
  return { thrown, wentAhead: next.mock.calls.length === 1 };
}

/** The person's country, and the areas on for them. */
function person(country: string, features: Array<FeatureKey>) {
  vi.mocked(loadRootProfile).mockResolvedValue({ ...DEFAULT_PROFILE, country });
  vi.mocked(loadRootFeatures).mockResolvedValue(features);
}

describe("areaGate", () => {
  beforeEach(() => {
    vi.mocked(getAuthSession).mockResolvedValue({
      user: { id: "user_1" },
      accessToken: "tok",
      headers: undefined,
    });
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("refuses a UK-only page to a person outside the UK, saying it is only for the UK", async () => {
    person("IE", ["budget"]);
    const { thrown, wentAhead } = await runGate("/app/pension");
    expect(thrown).toMatchObject({
      data: { kind: "not-found", comingSoon: "pension", ukOnly: true },
      init: { status: 404 },
    });
    expect(wentAhead).toBe(false);
  });

  it.each([
    ["the same area, closed for a person in the UK", "GB", "/app/pension", "pension"],
    ["an area that is not UK only, closed for a person outside it", "IE", "/app/debt", "debt"],
  ])("says coming soon for %s", async (_case, country, path, area) => {
    person(country, ["budget"]);
    const { thrown, wentAhead } = await runGate(path);
    expect(thrown).toHaveProperty("data.comingSoon", area);
    expect(thrown).not.toHaveProperty("data.ukOnly");
    expect(wentAhead).toBe(false);
  });

  it("still refuses, as coming soon, when the profile cannot be read", async () => {
    person("IE", ["budget"]);
    vi.mocked(loadRootProfile).mockRejectedValue(new Error("down"));
    const { thrown, wentAhead } = await runGate("/app/pension");
    // Still signed in, with neither profile nor flags, as the root loader answers.
    expect(thrown).toHaveProperty("data", {
      kind: "not-found",
      comingSoon: "pension",
      rootData: {
        user: { id: "user_1" },
        userProfile: null,
        features: null,
        isMobileClient: false,
        marketingUrl: expect.any(String),
      },
    });
    expect(wentAhead).toBe(false);
  });

  it("carries the root loader's data for the header, and never the access token", async () => {
    person("GB", ["budget"]);
    const { thrown } = await runGate("/app/pension");
    expect(thrown).toMatchObject({
      data: {
        rootData: {
          user: { id: "user_1" },
          userProfile: { ...DEFAULT_PROFILE, country: "GB" },
          features: ["budget"],
        },
      },
    });
    expect(JSON.stringify(thrown)).not.toContain("tok");
  });

  it("carries what else the frame shows, read for this person and page", async () => {
    person("GB", ["budget"]);
    readFrameData.mockResolvedValueOnce({ businessName: "Acme Ltd" });
    const { thrown } = await runGate("/app/pension");
    expect(thrown).toMatchObject({ data: { rootData: { businessName: "Acme Ltd" } } });
    expect(readFrameData).toHaveBeenCalledWith(
      "tok",
      expect.objectContaining({ features: ["budget"], pathname: "/app/pension" }),
    );
  });

  it("lets an open area, a page of no area, a save and unknown flags through", async () => {
    person("IE", ["budget"]);
    for (const [path, method] of [
      ["/app/budget", "GET"],
      ["/app/settings", "GET"],
      ["/app/pension", "POST"],
    ] as const) {
      expect(await runGate(path, method), path).toEqual({ thrown: undefined, wentAhead: true });
    }
    vi.mocked(loadRootFeatures).mockResolvedValue(null);
    expect(await runGate("/app/pension")).toEqual({ thrown: undefined, wentAhead: true });
  });

  it("lets a signed-out visitor through, reading nothing", async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      user: null,
      accessToken: null,
      headers: undefined,
    });
    expect(await runGate("/tools")).toEqual({ thrown: undefined, wentAhead: true });
    // The gate never sends a visitor to sign in: the page itself decides that.
    expect(getAuthSession).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ params: {} }),
      { ensureSignedIn: false },
    );
    expect(loadRootFeatures).not.toHaveBeenCalled();
    expect(loadRootProfile).not.toHaveBeenCalled();
  });
});
