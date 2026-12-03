// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { isPageEnabled } from "~/utils/pageConfig";
import { AUTH_NAV_ROUTES, filterNavRoutes } from "./navConfig";

const keys = (routes: ReturnType<typeof filterNavRoutes>) =>
  routes.flatMap((r) => (r.children ? r.children.map((c) => c.key) : [r.key]));
const topLevel = (routes: ReturnType<typeof filterNavRoutes>) => routes.map((r) => r.key);

describe("navConfig", () => {
  it("never lists Forecast (it redirects to Savings)", () => {
    expect(keys(AUTH_NAV_ROUTES)).not.toContain("forecast");
  });

  it("orders the top level Accounts, Budget, Tax and pay, Savings and pension, Debt and borrowing", () => {
    expect(topLevel(AUTH_NAV_ROUTES)).toEqual([
      "accounts",
      "budget",
      "taxAndPay",
      "savingsAndPension",
      "borrowing",
    ]);
  });

  it("keeps Mortgage with Debt under Debt and borrowing, not under Savings and pension", () => {
    const group = (key: string) =>
      AUTH_NAV_ROUTES.find((r) => r.key === key)?.children?.map((c) => c.key);
    expect(group("borrowing")).toEqual(["debt", "mortgage"]);
    expect(group("savingsAndPension")).toEqual(["savings", "pension", "retirement"]);
  });

  it("lists Retirement in the navigation wherever Pension is on (owner, 20 Nov 2026)", () => {
    expect(keys(AUTH_NAV_ROUTES)).toContain("retirement");
    const routesFor = (pages: Array<string>) =>
      filterNavRoutes(AUTH_NAV_ROUTES, pages, isPageEnabled).flatMap((r) =>
        r.children ? r.children.map((c) => c.route) : [r.route],
      );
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

  it("shows Self Assessment as a child of Tax and pay once the module is enabled", () => {
    const routes = filterNavRoutes(AUTH_NAV_ROUTES, ["budget", "tax"], isPageEnabled);
    expect(routes.find((r) => r.key === "taxAndPay")?.children?.map((c) => c.key)).toEqual([
      "takeHome",
      "tax",
    ]);
  });

  it("keeps the Debt and borrowing label when only the debt page is left, and drops empty groups", () => {
    const onlyDebt = filterNavRoutes(AUTH_NAV_ROUTES, ["debt"], isPageEnabled);
    // One nav label for the debt area for everyone (RESCORE R2-4): the group's, linking to debt.
    const borrowing = onlyDebt.find((r) => r.key === "borrowing");
    expect(borrowing?.route).toBe("/app/debt");
    expect(borrowing?.children).toBeUndefined();
    expect(topLevel(onlyDebt)).not.toContain("debt");
    expect(topLevel(onlyDebt)).not.toContain("savingsAndPension");
    const none = filterNavRoutes(AUTH_NAV_ROUTES, ["budget"], isPageEnabled);
    expect(topLevel(none)).toEqual(["budget", "taxAndPay"]);
  });

  it("collapses to the page's own label by default and to the group's when collapseTo is group", () => {
    const enabledAll = () => true;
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
