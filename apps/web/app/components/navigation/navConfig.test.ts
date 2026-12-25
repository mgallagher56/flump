// @vitest-environment node
import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  AUTH_NAV_ROUTES,
  HOME_NAV_ROUTE,
  MENU_FOOTER_ROUTES,
  isMenuRowInCountry,
  bottomBarTabs,
  DEFAULT_BOTTOM_BAR_TABS,
  filterNavRoutes,
  isPhoneTabAreaOn,
  isPhoneTabEnabled,
} from "./navConfig";
import type { NavRouteItem } from "./navConfig";

const keys = (routes: ReturnType<typeof filterNavRoutes>) =>
  routes.flatMap((r) => (r.children ? r.children.map((c) => c.key) : [r.key]));
const topLevel = (routes: ReturnType<typeof filterNavRoutes>) => routes.map((r) => r.key);

const routesFor = (pages: Array<string>) =>
  filterNavRoutes(AUTH_NAV_ROUTES, pages).flatMap((r) =>
    r.children ? r.children.map((c) => c.route) : [r.route],
  );

const group = (key: string) =>
  AUTH_NAV_ROUTES.find((r) => r.key === key)?.children?.map((c) => c.key);

/** The first entry of the menus: Budget, alone or as a group. */
const budgetWith = (features: ReadonlyArray<FeatureKey> | null, pages = ["budget", "splitCosts"]) =>
  filterNavRoutes(AUTH_NAV_ROUTES, pages, { features }).at(0);

/** The Income entry: one link, or a group with the pages picked beside it. */
const incomeWith = (features: ReadonlyArray<FeatureKey> | null, pages: Array<string>) =>
  filterNavRoutes(AUTH_NAV_ROUTES, pages, { features }).find((r) => r.key === "taxAndPay");

describe("navConfig", () => {
  it("never lists Forecast (it redirects to Savings)", () => {
    expect(keys(AUTH_NAV_ROUTES)).not.toContain("forecast");
  });

  it("gives every page an icon of its own, as the collapsed side menu shows icons alone", () => {
    const entries: Array<NavRouteItem> = [
      HOME_NAV_ROUTE,
      ...AUTH_NAV_ROUTES,
      ...MENU_FOOTER_ROUTES,
    ];
    const icons = entries.flatMap((entry) => entry.children ?? [entry]).map((page) => page.icon);
    expect(icons).not.toContain(undefined);
    expect(new Set(icons).size).toBe(icons.length);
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

  it("lists Year plan beside Budget once it is open and Budget is on, never as coming soon", () => {
    const open = ["budget", "yearPlan"] as const;
    expect(budgetWith(open, ["budget"])?.children?.map((c) => [c.key, c.route])).toEqual([
      ["budget", "/app/budget"],
      ["yearPlan", "/app/year-plan"],
    ]);
    for (const [features, pages] of [
      [["budget"], ["budget"]],
      [null, ["budget"]],
    ] as const) {
      expect(budgetWith(features, [...pages])).toMatchObject({ key: "budget" });
      expect(budgetWith(features, [...pages])?.children).toBeUndefined();
    }
    expect(budgetWith(open, ["savings"])?.key).not.toBe("yearPlan");
  });

  it("keeps Budget one direct link until Group expenses is open and picked, never listing it as coming soon", () => {
    const withoutYearPlan = FEATURE_KEYS.filter((key) => key !== "yearPlan" && key !== "plans");
    const closed = withoutYearPlan.filter((key) => key !== "splitCosts");
    for (const features of [closed, null]) {
      expect(budgetWith(features)).toMatchObject({ key: "budget", route: "/app/budget" });
      expect(budgetWith(features)?.children).toBeUndefined();
    }
    expect(budgetWith(withoutYearPlan, ["budget"])).toMatchObject({ route: "/app/budget" });
    expect(
      budgetWith(withoutYearPlan)?.children?.map((c) => [c.key, c.route, c.comingSoon]),
    ).toEqual([
      ["budget", "/app/budget", undefined],
      ["splitCosts", "/app/split-costs", undefined],
    ]);
    // Budget switched off: Group expenses is a link of its own, under its own name.
    expect(budgetWith(FEATURE_KEYS, ["savings", "splitCosts"])).toMatchObject({
      key: "splitCosts",
      route: "/app/split-costs",
    });
  });

  it("lists Plan a change under Budget only once it is open, and never with Budget switched off", () => {
    const closed = FEATURE_KEYS.filter((key) => !["splitCosts", "yearPlan", "plans"].includes(key));
    expect(budgetWith(closed)?.children).toBeUndefined();
    expect(budgetWith(null)?.children).toBeUndefined();
    expect(
      budgetWith([...closed, "plans"], ["budget"])?.children?.map((c) => [
        c.key,
        c.route,
        c.comingSoon,
      ]),
    ).toEqual([
      ["budget", "/app/budget", undefined],
      ["plans", "/app/plan-a-change", undefined],
    ]);
    const withoutBudget = filterNavRoutes(AUTH_NAV_ROUTES, ["savings"], { features: FEATURE_KEYS });
    expect(withoutBudget.flatMap((r) => r.children ?? [r]).map((r) => r.key)).not.toContain(
      "plans",
    );
  });

  it("lists Business in the Income group only once it is open and picked, never as coming soon", () => {
    const closed = FEATURE_KEYS.filter((key) => key !== "business");
    for (const [features, pages] of [
      [closed, ["business"]],
      [null, ["business"]],
      [FEATURE_KEYS, ["budget"]],
    ] as const) {
      expect(incomeWith(features, [...pages])).toMatchObject({ route: "/app/take-home" });
      expect(incomeWith(features, [...pages])?.children).toBeUndefined();
    }
    expect(
      incomeWith(FEATURE_KEYS, ["business"])?.children?.map((c) => [c.key, c.route, c.comingSoon]),
    ).toEqual([
      ["takeHome", "/app/take-home", undefined],
      ["business", "/app/business", undefined],
    ]);
  });

  it("leaves Business out once it is set up: the switch leads to it", () => {
    const income = filterNavRoutes(AUTH_NAV_ROUTES, ["business"], {
      features: FEATURE_KEYS,
      hasBusiness: true,
    }).find((route) => route.key === "taxAndPay");
    expect(income).toMatchObject({ route: "/app/take-home" });
    expect(income?.children).toBeUndefined();
  });

  it("has at most six top-level items", () => {
    expect(AUTH_NAV_ROUTES.length).toBeLessThanOrEqual(6);
  });

  it("collapses Tax and pay to a direct Take-home link while Self Assessment is off", () => {
    const routes = filterNavRoutes(AUTH_NAV_ROUTES, []);
    const taxAndPay = routes.find((r) => r.key === "taxAndPay");
    expect(taxAndPay?.children).toBeUndefined();
    expect(taxAndPay?.route).toBe("/app/take-home");
    expect(keys(routes)).not.toContain("tax");
  });

  it("shows Self Assessment under Pay once the module is enabled, and Work log only with the invoicing switch", () => {
    const routes = filterNavRoutes(AUTH_NAV_ROUTES, ["budget", "tax"]);
    expect(routes.find((r) => r.key === "taxAndPay")?.children?.map((c) => c.key)).toEqual([
      "takeHome",
      "tax",
    ]);
    const withInvoicing = filterNavRoutes(AUTH_NAV_ROUTES, ["budget", "tax", "invoicing"]);
    expect(withInvoicing.find((r) => r.key === "taxAndPay")?.children?.map((c) => c.key)).toEqual([
      "takeHome",
      "tax",
      "invoicing",
    ]);
  });

  it("shows Work log and invoicing under Pay by the invoicing switch alone (owner, 16 Dec 2026), keeping Pay as a group when Self Assessment is off", () => {
    const nothingStored = filterNavRoutes(AUTH_NAV_ROUTES, []);
    expect(nothingStored.find((r) => r.key === "taxAndPay")?.children).toBeUndefined();
    expect(keys(nothingStored)).not.toContain("invoicing");

    const invoicingNoTax = filterNavRoutes(AUTH_NAV_ROUTES, ["budget", "invoicing"]);
    const payGroup = invoicingNoTax.find((r) => r.key === "taxAndPay");
    expect(payGroup?.children?.map((c) => c.key)).toEqual(["takeHome", "invoicing"]);
    expect(payGroup?.children?.find((c) => c.key === "invoicing")?.route).toBe("/app/invoicing");

    // Self Assessment on without the switch no longer brings Work log with it.
    const taxOnly = filterNavRoutes(AUTH_NAV_ROUTES, ["tax"]);
    expect(taxOnly.find((r) => r.key === "taxAndPay")?.children?.map((c) => c.key)).toEqual([
      "takeHome",
      "tax",
    ]);
  });

  it("always lists Mortgage estimates, so Debt and borrowing never collapses, and drops empty groups", () => {
    const estimates = AUTH_NAV_ROUTES.flatMap((r) => r.children ?? []).find(
      (c) => c.key === "mortgageEstimates",
    );
    expect(estimates).toMatchObject({
      route: "/app/mortgage-estimates",
      alwaysOn: true,
    });
    // Debt only: the group keeps Cards and loans and Mortgage estimates, under its own label.
    const onlyDebt = filterNavRoutes(AUTH_NAV_ROUTES, ["debt"]);
    const borrowing = onlyDebt.find((r) => r.key === "borrowing");
    expect(borrowing?.children?.map((c) => c.route)).toEqual([
      "/app/debt",
      "/app/mortgage-estimates",
    ]);
    expect(topLevel(onlyDebt)).not.toContain("debt");
    expect(topLevel(onlyDebt)).not.toContain("savingsAndPension");
    // Debt and Mortgage both off: the group stays, with Mortgage estimates alone.
    const none = filterNavRoutes(AUTH_NAV_ROUTES, ["budget"]);
    expect(topLevel(none)).toEqual(["budget", "taxAndPay", "borrowing"]);
    expect(none.find((r) => r.key === "borrowing")?.route).toBe("/app/mortgage-estimates");
    // Every page on: three pages in the group.
    const all = filterNavRoutes(AUTH_NAV_ROUTES, ["debt", "mortgage"]);
    expect(all.find((r) => r.key === "borrowing")?.children?.map((c) => c.key)).toEqual([
      "debt",
      "mortgage",
      "mortgageEstimates",
    ]);
  });

  it("collapses to the page's own label by default and to the group's when collapseTo is group", () => {
    const child = { key: "a", route: "/a", alwaysOn: true };
    const [byChild] = filterNavRoutes([{ key: "g", children: [child] }], []);
    expect(byChild.key).toBe("a");
    const [byGroup] = filterNavRoutes([{ key: "g", collapseTo: "group", children: [child] }], []);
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
  const shown = (features: ReadonlyArray<FeatureKey> | null, pages = allPages) =>
    keys(filterNavRoutes(AUTH_NAV_ROUTES, pages, { features }));

  it("leaves the menus as they are while every area is open or the flags are unknown", () => {
    expect(shown(openAllBut("splitCosts", "yearPlan", "plans"))).toEqual(shown(null));
  });

  // Owner choice, 16 December 2026: a page still to come shows, marked "Coming soon".
  const soon = (features: ReadonlyArray<FeatureKey>, pages = allPages) =>
    filterNavRoutes(AUTH_NAV_ROUTES, pages, { features })
      .flatMap((route) => route.children ?? [route])
      .flatMap((route) => (route.comingSoon ? [route.key] : []));

  it("keeps a chosen page whose area is closed, and an always-on one, marked coming soon", () => {
    const features = openAllBut(
      "debt",
      "pay",
      "mortgageEstimates",
      "splitCosts",
      "yearPlan",
      "plans",
    );
    expect(shown(features)).toEqual(shown(null));
    expect(soon(features)).toEqual(["takeHome", "debt", "mortgageEstimates"]);
    expect(soon(openAllBut())).toEqual([]);
  });

  it("never lists a page the person did not choose, open or not", () => {
    const routes = filterNavRoutes(AUTH_NAV_ROUTES, ["budget"], {
      features: openAllBut("debt", "savings"),
    });
    const listed = routes.flatMap((route) => route.children ?? [route]).map((r) => r.key);
    expect(listed).not.toContain("debt");
    expect(listed).not.toContain("savings");
  });

  it("marks Work log coming soon when its own area is closed; Self Assessment's area does not touch it", () => {
    const withInvoicing = [...allPages, "invoicing"];
    expect(soon(openAllBut("workLog"), withInvoicing)).toContain("invoicing");
    expect(shown(openAllBut("selfAssessment"))).not.toContain("invoicing");
    expect(soon(openAllBut("selfAssessment"))).toEqual(["tax"]);
    expect(shown(openAllBut("selfAssessment"), withInvoicing)).toContain("invoicing");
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

const rows = (country: string) =>
  MENU_FOOTER_ROUTES.filter((row) => isMenuRowInCountry(row, country)).map((row) => row.key);

describe("the navigation by country", () => {
  const allPages = [
    "accounts",
    "budget",
    "debt",
    "savings",
    "pension",
    "mortgage",
    "tax",
    "invoicing",
  ];
  const listed = (country: string, features: ReadonlyArray<FeatureKey> | null = null) =>
    filterNavRoutes(AUTH_NAV_ROUTES, allPages, { features, country })
      .flatMap((route) => route.children ?? [route])
      .map((route) => route.key);

  it("leaves out the UK-only pages elsewhere, never marking them coming soon", () => {
    const gone = listed("GB").filter((key) => !listed("IE").includes(key));
    expect(gone.toSorted()).toEqual(["mortgageEstimates", "pension", "retirement", "tax"]);
    // Closed for the country, their areas are off in the flags too: still not listed.
    expect(
      listed("IE", openAllBut("selfAssessment", "pension", "splitCosts", "yearPlan", "plans")),
    ).toEqual(listed("IE"));
  });

  it("keeps the pages that work anywhere", () => {
    for (const key of ["budget", "savings", "debt", "mortgage", "invoicing"]) {
      expect(listed("IE")).toContain(key);
    }
  });

  it("leaves Calculators, Money guides and the help page out of the rows under the pages", () => {
    const uk = rows("GB");
    expect(uk).toEqual(MENU_FOOTER_ROUTES.map((row) => row.key));
    const abroad: ReadonlyArray<string> = rows("IE");
    expect(uk.filter((key) => !abroad.includes(key)).toSorted()).toEqual([
      "learn",
      "moneyHelp",
      "tools",
    ]);
  });
});
