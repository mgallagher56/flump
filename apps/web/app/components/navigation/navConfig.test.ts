// @vitest-environment node
import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { isPageEnabled } from "~/utils/pageConfig";
import {
  AUTH_NAV_ROUTES,
  bottomBarTabs,
  DEFAULT_BOTTOM_BAR_TABS,
  filterNavRoutes,
  isPhoneTabAreaOn,
  isPhoneTabEnabled,
} from "./navConfig";

const keys = (routes: ReturnType<typeof filterNavRoutes>) =>
  routes.flatMap((r) => (r.children ? r.children.map((c) => c.key) : [r.key]));
const topLevel = (routes: ReturnType<typeof filterNavRoutes>) => routes.map((r) => r.key);

const enabledAll = () => true;

const routesFor = (pages: Array<string>) =>
  filterNavRoutes(AUTH_NAV_ROUTES, pages, isPageEnabled).flatMap((r) =>
    r.children ? r.children.map((c) => c.route) : [r.route],
  );

const group = (key: string) =>
  AUTH_NAV_ROUTES.find((r) => r.key === key)?.children?.map((c) => c.key);

describe("navConfig", () => {
  it("never lists Forecast (it redirects to Savings)", () => {
    expect(keys(AUTH_NAV_ROUTES)).not.toContain("forecast");
  });

  it("orders the top level Budget, Tax and pay, Savings and retirement, Debt and borrowing", () => {
    // Accounts is not a menu area (owner, 12 Dec 2026): it is a drawer footer row and a top bar link.
    expect(topLevel(AUTH_NAV_ROUTES)).toEqual([
      "budget",
      "taxAndPay",
      "savingsAndPension",
      "borrowing",
    ]);
  });

  it("keeps Mortgage with Debt under Debt and borrowing, not under Savings and retirement", () => {
    expect(group("borrowing")).toEqual(["debt", "mortgage", "mortgageEstimates"]);
    expect(group("savingsAndPension")).toEqual(["savings", "pension", "retirement"]);
  });

  it("lists Retirement in the navigation wherever Pension is on (owner, 20 Nov 2026)", () => {
    expect(keys(AUTH_NAV_ROUTES)).toContain("retirement");
    expect(routesFor(["accounts", "pension"])).toContain("/app/retirement");
    expect(routesFor(["accounts"])).not.toContain("/app/retirement");
    const routeFiles = Object.keys(import.meta.glob("../../routes/app.retirement.tsx"));
    expect(routeFiles).toEqual(["../../routes/app.retirement.tsx"]);
  });

  it("has at most six top-level items", () => {
    expect(AUTH_NAV_ROUTES.length).toBeLessThanOrEqual(6);
  });

  it("collapses Tax and pay to a direct Take-home link while Self Assessment is off", () => {
    const routes = filterNavRoutes(AUTH_NAV_ROUTES, [], isPageEnabled);
    const taxAndPay = routes.find((r) => r.key === "taxAndPay");
    expect(taxAndPay?.children).toBeUndefined();
    expect(taxAndPay?.route).toBe("/app/take-home");
    expect(keys(routes)).not.toContain("tax");
  });

  it("shows Self Assessment and Work log and invoicing under Pay once the module is enabled", () => {
    const routes = filterNavRoutes(AUTH_NAV_ROUTES, ["budget", "tax"], isPageEnabled);
    expect(routes.find((r) => r.key === "taxAndPay")?.children?.map((c) => c.key)).toEqual([
      "takeHome",
      "tax",
      "invoicing",
    ]);
  });

  it("shows Work log and invoicing under Pay for the self-employed or with Self Assessment on, keeping Pay as a group when Self Assessment is off", () => {
    const notSelfEmployed = filterNavRoutes(AUTH_NAV_ROUTES, [], isPageEnabled, {
      selfEmployed: false,
    });
    expect(notSelfEmployed.find((r) => r.key === "taxAndPay")?.children).toBeUndefined();
    expect(keys(notSelfEmployed)).not.toContain("invoicing");

    const selfEmployedNoTax = filterNavRoutes(AUTH_NAV_ROUTES, [], isPageEnabled, {
      selfEmployed: true,
    });
    const payGroup = selfEmployedNoTax.find((r) => r.key === "taxAndPay");
    expect(payGroup?.children?.map((c) => c.key)).toEqual(["takeHome", "invoicing"]);
    expect(payGroup?.children?.find((c) => c.key === "invoicing")?.route).toBe("/app/invoicing");

    const selfEmployedWithTax = filterNavRoutes(AUTH_NAV_ROUTES, ["tax"], isPageEnabled, {
      selfEmployed: true,
    });
    expect(
      selfEmployedWithTax.find((r) => r.key === "taxAndPay")?.children?.map((c) => c.key),
    ).toEqual(["takeHome", "tax", "invoicing"]);

    // A salary with self-employed work on the side: Self Assessment on is enough.
    const employedWithTax = filterNavRoutes(AUTH_NAV_ROUTES, ["tax"], isPageEnabled, {
      selfEmployed: false,
    });
    expect(employedWithTax.find((r) => r.key === "taxAndPay")?.children?.map((c) => c.key)).toEqual(
      ["takeHome", "tax", "invoicing"],
    );
  });

  it("always lists Mortgage estimates, so Debt and borrowing never collapses, and drops empty groups", () => {
    const estimates = AUTH_NAV_ROUTES.flatMap((r) => r.children ?? []).find(
      (c) => c.key === "mortgageEstimates",
    );
    expect(estimates).toMatchObject({
      route: "/app/mortgage-estimates",
      description: "navMortgageEstimatesDesc",
      alwaysOn: true,
    });
    // Debt only: the group keeps Cards and loans and Mortgage estimates, under its own label.
    const onlyDebt = filterNavRoutes(AUTH_NAV_ROUTES, ["debt"], isPageEnabled);
    const borrowing = onlyDebt.find((r) => r.key === "borrowing");
    expect(borrowing?.children?.map((c) => c.route)).toEqual([
      "/app/debt",
      "/app/mortgage-estimates",
    ]);
    expect(topLevel(onlyDebt)).not.toContain("debt");
    expect(topLevel(onlyDebt)).not.toContain("savingsAndPension");
    // Debt and Mortgage both off: the group stays, with Mortgage estimates alone.
    const none = filterNavRoutes(AUTH_NAV_ROUTES, ["budget"], isPageEnabled);
    expect(topLevel(none)).toEqual(["budget", "taxAndPay", "borrowing"]);
    expect(none.find((r) => r.key === "borrowing")?.route).toBe("/app/mortgage-estimates");
    // Every page on: three pages in the group.
    const all = filterNavRoutes(AUTH_NAV_ROUTES, ["debt", "mortgage"], isPageEnabled);
    expect(all.find((r) => r.key === "borrowing")?.children?.map((c) => c.key)).toEqual([
      "debt",
      "mortgage",
      "mortgageEstimates",
    ]);
  });

  it("collapses to the page's own label by default and to the group's when collapseTo is group", () => {
    const child = { key: "a", route: "/a" };
    const [byChild] = filterNavRoutes([{ key: "g", children: [child] }], [], enabledAll);
    expect(byChild.key).toBe("a");
    const [byGroup] = filterNavRoutes(
      [{ key: "g", collapseTo: "group", children: [child] }],
      [],
      enabledAll,
    );
    expect(byGroup.key).toBe("g");
    expect(byGroup.route).toBe("/a");
  });

  it("labels the Self Assessment page by its plain name, not the module key", () => {
    const tax = AUTH_NAV_ROUTES.flatMap((r) => r.children ?? []).find((c) => c.key === "tax");
    expect(tax?.label).toBe("selfAssessment");
  });
});

const routes = (tabs: ReturnType<typeof bottomBarTabs>) => tabs.map((tab) => tab.to);
const labelKeys = (tabs: ReturnType<typeof bottomBarTabs>) => tabs.map((tab) => tab.labelKey);

describe("bottomBarTabs", () => {
  it("with no profile (signed out or still loading): Home, Budget, Pay and Savings", () => {
    expect(routes(bottomBarTabs(null))).toEqual([
      "/",
      "/app/budget",
      "/app/take-home",
      "/app/savings",
    ]);
    expect(DEFAULT_BOTTOM_BAR_TABS.map((tab) => tab.key)).toEqual([
      "home",
      "budget",
      "taxAndPay",
      "savings",
    ]);
  });

  it("nothing saved: the default three", () => {
    expect(routes(bottomBarTabs({ phoneTabs: null, enabledPages: [] }))).toEqual(
      routes(bottomBarTabs(null)),
    );
  });

  it("shows the saved three after Home, in their order, with short labels", () => {
    const tabs = bottomBarTabs({
      phoneTabs: ["debt", "pension", "mortgage"],
      enabledPages: ["debt", "pension", "mortgage"],
    });
    expect(routes(tabs)).toEqual(["/", "/app/debt", "/app/pension", "/app/mortgage"]);
    expect(labelKeys(tabs)).toEqual(["home", "phoneTabDebt", "pension", "mortgage"]);
  });

  it("opens Self Assessment from Tax when it is switched on", () => {
    const tabs = bottomBarTabs({
      phoneTabs: ["tax", "takeHome", "retirement"],
      enabledPages: ["tax", "pension"],
    });
    expect(routes(tabs)).toEqual([
      "/",
      "/app/self-assessment",
      "/app/take-home",
      "/app/retirement",
    ]);
    expect(labelKeys(tabs)).toEqual(["home", "phoneTabTax", "taxAndPay", "retirement"]);
  });

  it("skips a switched-off pick and fills the gap from the defaults", () => {
    // Tax is opt-in and off here, so Pay (the first default not picked) takes its place.
    const tabs = bottomBarTabs({ phoneTabs: ["tax", "savings", "budget"], enabledPages: [] });
    expect(routes(tabs)).toEqual(["/", "/app/savings", "/app/budget", "/app/take-home"]);
  });

  it("keeps Pay with every page switched off, as take-home pay is always on", () => {
    const tabs = bottomBarTabs({
      phoneTabs: ["takeHome", "debt", "savings"],
      enabledPages: ["mortgage"],
    });
    // Debt and Savings are off. No default is on but Pay (already shown), so the full list gives
    // Mortgage; the last slot falls back to the first default not shown, Budget, which is off.
    expect(routes(tabs)).toEqual(["/", "/app/take-home", "/app/mortgage", "/app/budget"]);
  });
});

/** Every rollout flag on except the ones named. */
const openAllBut = (...closed: Array<FeatureKey>) =>
  FEATURE_KEYS.filter((k) => !closed.includes(k));

describe("rollout flags in the navigation", () => {
  const allPages = ["accounts", "budget", "debt", "savings", "pension", "mortgage", "tax"];
  const shown = (features: ReadonlyArray<FeatureKey> | null, selfEmployed = false) =>
    keys(filterNavRoutes(AUTH_NAV_ROUTES, allPages, isPageEnabled, { features, selfEmployed }));

  it("leaves the menus as they are while every area is open or the flags are unknown", () => {
    expect(shown(openAllBut())).toEqual(shown(null));
  });

  // Owner choice, 16 December 2026: a page still to come shows, marked "Coming soon".
  const soon = (features: ReadonlyArray<FeatureKey>, selfEmployed = false) =>
    filterNavRoutes(AUTH_NAV_ROUTES, allPages, isPageEnabled, { features, selfEmployed })
      .flatMap((route) => route.children ?? [route])
      .flatMap((route) => (route.comingSoon ? [route.key] : []));

  it("keeps a chosen page whose area is closed, and an always-on one, marked coming soon", () => {
    const features = openAllBut("debt", "pay", "mortgageEstimates");
    expect(shown(features)).toEqual(shown(null));
    expect(soon(features)).toEqual(["takeHome", "debt", "mortgageEstimates"]);
    expect(soon(openAllBut())).toEqual([]);
  });

  it("never lists a page the person did not choose, open or not", () => {
    const routes = filterNavRoutes(AUTH_NAV_ROUTES, ["budget"], isPageEnabled, {
      features: openAllBut("debt", "savings"),
    });
    const listed = routes.flatMap((route) => route.children ?? [route]).map((r) => r.key);
    expect(listed).not.toContain("debt");
    expect(listed).not.toContain("savings");
  });

  it("marks Work log coming soon when its own area is closed; Self Assessment still to come does not open it", () => {
    expect(soon(openAllBut("workLog"), true)).toContain("invoicing");
    expect(shown(openAllBut("selfAssessment"), false)).not.toContain("invoicing");
    expect(soon(openAllBut("selfAssessment"), false)).toEqual(["tax"]);
    expect(shown(openAllBut("selfAssessment"), true)).toContain("invoicing");
  });

  it("never offers a phone tab whose area is closed, even to top the bar up", () => {
    const profile = { phoneTabs: ["savings", "debt", "budget"], enabledPages: allPages };
    const tabs = bottomBarTabs(profile, openAllBut("savings", "debt")).map((t) => t.to);
    expect(tabs).not.toContain("/app/savings");
    expect(tabs).not.toContain("/app/debt");
    expect(tabs).toContain("/app/budget");
  });

  it("isPhoneTabEnabled answers no for a tab whose area is closed", () => {
    expect(isPhoneTabEnabled(allPages, "takeHome", { features: openAllBut("pay") })).toBe(false);
    expect(isPhoneTabEnabled(allPages, "takeHome", { features: openAllBut() })).toBe(true);
    expect(isPhoneTabAreaOn("budget", openAllBut("budget"))).toBe(false);
  });
});
