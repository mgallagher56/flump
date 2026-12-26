import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  buildBottomBarItems,
  buildNavManifest,
  areaTabsFor,
  findActiveAreaKey,
  findActiveBottomBarKey,
  findActiveNavKey,
  profileTabs,
  MORE_NAV_KEY,
  topBarItems,
} from "./buildNavManifest";
import { bottomBarTabs } from "./navConfig";

const t = (key: string, fallback?: string) => fallback ?? key;
const base = { enabledPages: [] as Array<string>, t };

describe("buildNavManifest", () => {
  it("signed out: Home and the pages that need no account", () => {
    const items = buildNavManifest({ ...base, signedIn: false });
    expect(items.map((i) => [i.key, i.href])).toEqual([
      ["home", "/"],
      ["tools", "/tools"],
      ["learn", "/learn"],
    ]);
  });

  it("signed in: home plus the filtered nav, groups keep their children", () => {
    const items = buildNavManifest({
      ...base,
      signedIn: true,
      enabledPages: ["accounts", "budget", "savings", "pension", "debt", "mortgage"],
    });
    const keys = items.map((i) => i.key);
    // Accounts is not a menu area (owner, 12 Dec 2026), though it is switched on here.
    expect(keys.slice(0, 3)).toEqual(["home", "budget", "taxAndPay"]);
    expect(keys).not.toContain("accounts");
    const savings = items.find((i) => i.key === "savingsAndPension");
    expect(savings?.children?.map((c) => c.href)).toEqual([
      "/app/savings",
      "/app/pension",
      "/app/retirement",
    ]);
    expect(savings?.href).toBe("/app/savings");
  });

  it("signed in: Home leads and no item is held back to wide screens", () => {
    const items = buildNavManifest({
      ...base,
      signedIn: true,
      enabledPages: ["accounts", "budget", "savings", "pension", "debt", "mortgage"],
    });
    // The links show together from navWide; below that the drawer holds them all (one menu).
    expect(items.map((i) => i.key)).toEqual([
      "home",
      "budget",
      "taxAndPay",
      "savingsAndPension",
      "borrowing",
    ]);
    expect(items.some((i) => i.wideOnly)).toBe(false);
  });

  it("tags a chosen page whose area is not open yet, and only that page, Coming soon", () => {
    const features = FEATURE_KEYS.filter((key) => key !== "savings" && key !== "budget");
    const items = buildNavManifest({ ...base, signedIn: true, features });
    const tagged = items.flatMap((item) => [item, ...(item.children ?? [])]);
    const badges = tagged.flatMap((item) => (item.badge ? [`${item.key}:${item.badge}`] : []));
    expect(badges).toEqual(["budget:Coming soon", "savings:Coming soon"]);
  });

  it("drops switched-off pages", () => {
    const items = buildNavManifest({ ...base, signedIn: true, enabledPages: ["accounts"] });
    expect(items.map((i) => i.key)).not.toContain("budget");
  });

  it("shows Work log and invoicing under Income when signed in with the invoicing switch on", () => {
    const invoicingPages = ["accounts", "budget", "invoicing"];
    const signedOut = buildNavManifest({ ...base, signedIn: false, enabledPages: invoicingPages });
    expect(signedOut.map((i) => i.key)).toEqual(["home", "tools", "learn"]);

    const switchOff = buildNavManifest({ ...base, signedIn: true });
    expect(switchOff.find((i) => i.key === "taxAndPay")?.children).toBeUndefined();

    const selfEmployed = buildNavManifest({
      ...base,
      signedIn: true,
      enabledPages: invoicingPages,
    });
    const pay = selfEmployed.find((i) => i.key === "taxAndPay");
    expect(pay?.children?.map((c) => ({ key: c.key, href: c.href, label: c.label }))).toEqual([
      { key: "takeHome", href: "/app/take-home", label: "Income" },
      { key: "invoicing", href: "/app/invoicing", label: "Work log and invoicing" },
    ]);
    expect(findActiveNavKey(selfEmployed, "/app/invoicing")).toBe("invoicing");

    // Self Assessment alone no longer brings Work log (owner, 16 Dec 2026).
    const withTax = buildNavManifest({
      ...base,
      signedIn: true,
      enabledPages: ["accounts", "budget", "tax"],
    });
    expect(withTax.find((i) => i.key === "taxAndPay")?.children?.map((c) => c.key)).toEqual([
      "takeHome",
      "tax",
    ]);
  });
});

/** The marked key on a page, by default a Group expenses group's. */
const keyWith = (
  features: ReadonlyArray<FeatureKey> | null,
  enabledPages: Array<string>,
  path = "/app/split-costs/00000000-0000-4000-8000-000000000100",
) => findActiveNavKey(buildNavManifest({ ...base, signedIn: true, enabledPages, features }), path);

describe("active keys", () => {
  const items = buildNavManifest({
    ...base,
    signedIn: true,
    enabledPages: ["accounts", "budget", "savings", "pension"],
  });
  it("matches a child by path prefix", () => {
    expect(findActiveNavKey(items, "/app/pension/projection")).toBe("pension");
  });
  it("marks Mortgage estimates, not Mortgage, on /app/mortgage-estimates", () => {
    const withMortgage = buildNavManifest({
      ...base,
      signedIn: true,
      enabledPages: ["mortgage"],
    });
    expect(findActiveNavKey(withMortgage, "/app/mortgage-estimates")).toBe("mortgageEstimates");
    expect(findActiveNavKey(withMortgage, "/app/mortgage")).toBe("mortgage");
    const borrowing = withMortgage.find((i) => i.key === "borrowing");
    expect(borrowing?.children?.map((c) => [c.label, c.href])).toEqual([
      ["Mortgage", "/app/mortgage"],
      ["Mortgage estimates", "/app/mortgage-estimates"],
    ]);
  });
  it("marks Group expenses under Budget once it is open and picked, alone with Budget off, and nothing before", () => {
    expect(keyWith(FEATURE_KEYS, ["budget", "splitCosts"])).toBe("splitCosts");
    expect(keyWith(FEATURE_KEYS, ["budget"])).toBeUndefined();
    expect(keyWith(FEATURE_KEYS, ["savings", "splitCosts"])).toBe("splitCosts");
    expect(keyWith(null, ["budget", "splitCosts"])).toBeUndefined();
  });
  it("marks Business in the person's own menu while there is none to switch to", () => {
    expect(keyWith(FEATURE_KEYS, ["budget", "business"], "/app/business")).toBe("business");
    expect(keyWith(FEATURE_KEYS, ["budget"], "/app/business")).toBeUndefined();
    expect(keyWith(null, ["business"], "/app/business")).toBeUndefined();
  });
  it("marks one of the business's pages inside it, and its Home only on itself", () => {
    const business = buildNavManifest({
      ...base,
      signedIn: true,
      enabledPages: [],
      business: true,
    });
    expect(business.map((item) => item.label)).toEqual([
      "Home",
      "Costs",
      "Payments",
      "Money in",
      "Dates",
      "People",
    ]);
    expect(findActiveNavKey(business, "/app/business")).toBe("home");
    expect(findActiveNavKey(business, "/app/business/costs")).toBe("costs");
    expect(findActiveNavKey(business, "/app/business/payments")).toBe("payments");
  });
  it("matches Home only on exactly /", () => {
    expect(findActiveNavKey(items, "/")).toBe("home");
    expect(findActiveNavKey(items, "/app/budget")).toBe("budget");
  });
  it("bottom bar: Self Assessment belongs to Tax and pay", () => {
    expect(findActiveBottomBarKey("/app/self-assessment")).toBe("taxAndPay");
    expect(findActiveBottomBarKey("/app/debt")).toBeUndefined();
    expect(findActiveBottomBarKey("/sandbox")).toBeUndefined();
  });
  it.each([
    ["/", "home"],
    // Accounts is no longer a default tab: its pages mark no tab.
    ["/app/accounts", undefined],
    ["/app/accounts/history", undefined],
    ["/app/accounts/abc", undefined],
    ["/app/budget", "budget"],
    ["/app/take-home", "taxAndPay"],
    ["/app/self-assessment", "taxAndPay"],
    ["/app/invoicing", "taxAndPay"],
    ["/app/savings", "savings"],
    // The rest of an area marks the tab its first page has (owner, 23 Dec 2026).
    ["/app/pension", "savings"],
    ["/app/retirement", "savings"],
    ["/app/split-costs/abc", "budget"],
    ["/app/debt", undefined],
    ["/app/mortgage", undefined],
    ["/app/profile", undefined],
    ["/app/imports", undefined],
    ["/app/budgeting", undefined],
    ["/tools", undefined],
  ])("bottom bar: %s marks %s and nothing unrelated", (pathname, key) => {
    expect(findActiveBottomBarKey(pathname)).toBe(key);
  });
});

describe("buildBottomBarItems", () => {
  it("four tabs plus More", () => {
    expect(buildBottomBarItems(t).map((i) => i.key)).toEqual([
      "home",
      "budget",
      "taxAndPay",
      "savings",
      MORE_NAV_KEY,
    ]);
  });
});

describe("Work log as a phone tab", () => {
  it("shows with the invoicing switch on and marks the invoicing page as its own", () => {
    const tabs = bottomBarTabs({
      phoneTabs: ["invoicing", "accounts", "budget"],
      enabledPages: ["accounts", "budget", "invoicing"],
    });
    expect(buildBottomBarItems(t, tabs).map((i) => [i.label, i.href])[1]).toEqual([
      "Work log",
      "/app/invoicing",
    ]);
    expect(findActiveBottomBarKey("/app/invoicing", tabs)).toBe("invoicing");
    // Self Assessment alone no longer brings it.
    const taxOnly = bottomBarTabs({
      phoneTabs: ["invoicing", "accounts", "budget"],
      enabledPages: ["accounts", "budget", "tax"],
    });
    expect(taxOnly.map((tab) => tab.key)).not.toContain("invoicing");
  });

  it("is skipped, with the next default filling in, for others", () => {
    const tabs = bottomBarTabs({
      phoneTabs: ["invoicing", "accounts", "budget"],
      enabledPages: ["accounts", "budget"],
    });
    expect(tabs.map((tab) => tab.key)).toEqual(["home", "accounts", "budget", "taxAndPay"]);
    expect(findActiveBottomBarKey("/app/invoicing", tabs)).toBe("taxAndPay");
  });
});

describe("a bar with the person's own tabs", () => {
  const tabs = bottomBarTabs({
    phoneTabs: ["tax", "pension", "debt"],
    enabledPages: ["tax", "pension", "debt"],
  });

  it("lists Home, the three picks with short labels, then More", () => {
    const items = buildBottomBarItems(t, tabs);
    expect(items.map((i) => [i.label, i.href])).toEqual([
      ["Home", "/"],
      ["Tax", "/app/self-assessment"],
      ["Pension", "/app/pension"],
      ["Debt", "/app/debt"],
      ["More", "#"],
    ]);
  });

  it.each([
    ["/", "home"],
    ["/app/self-assessment", "tax"],
    ["/app/pension", "pension"],
    ["/app/pension/projection", "pension"],
    ["/app/debt", "debt"],
    // Not in this bar: they live under More, so no tab is marked.
    ["/app/accounts", undefined],
    ["/app/take-home", undefined],
    ["/app/retirement", undefined],
  ])("marks %s as %s", (pathname, key) => {
    expect(findActiveBottomBarKey(pathname, tabs)).toBe(key);
  });

  it("Self Assessment marks nothing when neither Tax nor Pay is a tab", () => {
    const noPay = bottomBarTabs({ phoneTabs: ["savings", "pension", "debt"], enabledPages: [] });
    expect(findActiveBottomBarKey("/app/self-assessment", noPay)).toBeUndefined();
    expect(findActiveBottomBarKey("/app/savings", noPay)).toBe("savings");
  });

  it("Mortgage estimates does not mark the Mortgage tab", () => {
    const withMortgage = bottomBarTabs({
      phoneTabs: ["mortgage", "budget", "accounts"],
      enabledPages: [],
    });
    expect(findActiveBottomBarKey("/app/mortgage", withMortgage)).toBe("mortgage");
    expect(findActiveBottomBarKey("/app/mortgage-estimates", withMortgage)).toBeUndefined();
  });
});

describe("the top bar and each area's row of pages", () => {
  const items = buildNavManifest({
    ...base,
    signedIn: true,
    enabledPages: ["budget", "tax", "invoicing", "savings", "pension", "debt"],
  });

  it("the top bar has one plain link for each area, to its first page", () => {
    const bar = topBarItems(items);
    expect(bar.map((item) => item.href)).toEqual([
      "/",
      "/app/budget",
      "/app/take-home",
      "/app/savings",
      "/app/debt",
    ]);
    expect(bar.flatMap((item) => item.children ?? [])).toEqual([]);
  });

  it("an area opens its first page that is open to the person, not one coming soon", () => {
    // Savings is chosen but not open yet; Pension is.
    const early = buildNavManifest({
      ...base,
      signedIn: true,
      enabledPages: ["savings", "pension"],
      features: ["pay", "pension"],
    });
    const savings = topBarItems(early).find((item) => item.key === "savingsAndPension");
    expect(savings?.href).toBe("/app/pension");
  });

  it.each([
    ["/app/take-home", "taxAndPay"],
    ["/app/invoicing/abc", "taxAndPay"],
    ["/app/pension", "savingsAndPension"],
    ["/app/budget", "budget"],
    ["/", "home"],
    ["/app/settings", undefined],
  ])("%s marks %s in the top bar", (pathname, key) => {
    expect(findActiveAreaKey(items, pathname)).toBe(key);
  });

  it("the row lists the pages of the area the page is in, with a short name for a long one", () => {
    const row = areaTabsFor(t, items, "/app/self-assessment/rental");
    expect(row?.label).toBe("Income");
    expect(row?.items.map((page) => [page.href, page.label, page.shortLabel])).toEqual([
      ["/app/take-home", "Income", undefined],
      ["/app/self-assessment", "Self Assessment", undefined],
      ["/app/invoicing", "Work log and invoicing", "Work log"],
    ]);
  });

  it.each(["/", "/app/accounts", "/app/settings", "/app/budget"])(
    "%s has no row: it is in no area, or in one with a single page",
    (pathname) => {
      expect(areaTabsFor(t, items, pathname)).toBeUndefined();
    },
  );

  it.each(["/app/profile", "/app/settings"])("%s has a row of Profile and Settings", (pathname) => {
    const row = profileTabs(t, pathname);
    expect(row?.label).toBe("Profile");
    expect(row?.items.map((page) => [page.href, page.label])).toEqual([
      ["/app/profile", "Profile"],
      ["/app/settings", "Settings"],
    ]);
  });

  it.each(["/", "/app/accounts", "/app/pension"])("%s has no such row", (pathname) => {
    expect(profileTabs(t, pathname)).toBeUndefined();
  });
});
