import { FEATURE_KEYS, withSectionSwitches } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { findMorePage } from "./navItems";
import {
  featureGroups,
  groupHolding,
  isMoreRowListed,
  moreEntries,
  moreFooterEntries,
} from "./pageSwitches";

// Web's own menus and grid are compared over every combination by apps/web's mobileNavParity.test.tsx; these
// pin what only the app adds: the page a collapsed row opens, its footer and Imports in the grid.
const incomeEntry = (list?: Array<string>) =>
  moreEntries(list, { selfEmployed: true }).find((e) => e.key === "taxAndPay");

const footerKeys = (features: Array<FeatureKey>) =>
  moreFooterEntries({ features }).map((page) => page.key);

describe("pageSwitches", () => {
  it("with nothing stored lists the default groups, Self Assessment absent", () => {
    expect(moreEntries(undefined).map((e) => [e.kind, e.key])).toEqual([
      ["row", "budget"],
      ["row", "taxAndPay"],
      ["group", "savingsAndPension"],
      ["group", "borrowing"],
    ]);
  });

  it("with Self Assessment and the invoicing switch on, Income's group holds both", () => {
    const list = withSectionSwitches([], { tax: true, invoicing: true });
    const pay = moreEntries(list).find((entry) => entry.key === "taxAndPay");
    expect(pay).toEqual({
      kind: "group",
      key: "taxAndPay",
      label: "Income",
      pages: [
        {
          key: "takeHome",
          label: "Income",
          icon: "banknote",
          webRoute: "/app/take-home",
          alwaysOn: true,
        },
        {
          key: "tax",
          label: "Self Assessment",
          icon: "file-text",
          webRoute: "/app/self-assessment",
        },
        {
          key: "invoicing",
          label: "Work log and invoicing",
          icon: "clipboard-list",
          webRoute: "/app/invoicing",
        },
      ],
    });
  });

  it("a group left with one page opens that page, under the group's name when web says so", () => {
    // Debt only: "Debt and borrowing" (collapseTo group) opening Cards and loans.
    const [, savings, borrowing] = moreEntries(["savings", "debt"]);
    expect(borrowing).toEqual({
      kind: "row",
      key: "borrowing",
      label: "Debt and borrowing",
      icon: "trending-down",
      webRoute: "/app/debt",
      pageKey: "debt",
    });
    // Savings only: the page's own name.
    expect(savings).toMatchObject({ kind: "row", key: "savings", label: "Savings" });
    for (const entry of [savings, borrowing]) {
      if (entry?.kind !== "row") {
        throw new Error("expected a row");
      }
      expect(findMorePage(entry.pageKey)?.webRoute).toBe(entry.webRoute);
    }
  });

  it("shows Work log and invoicing under Income by the invoicing switch alone (owner, 16 Dec 2026)", () => {
    expect(
      moreEntries(["debt", "savings", "pension", "mortgage", "invoicing"]).find(
        (entry) => entry.key === "taxAndPay",
      ),
    ).toEqual({
      kind: "group",
      key: "taxAndPay",
      label: "Income",
      pages: [
        {
          key: "takeHome",
          label: "Income",
          icon: "banknote",
          webRoute: "/app/take-home",
          alwaysOn: true,
        },
        {
          key: "invoicing",
          label: "Work log and invoicing",
          icon: "clipboard-list",
          webRoute: "/app/invoicing",
        },
      ],
    });
    // Self-employed main work no longer brings it, and nor does Self Assessment alone.
    expect(incomeEntry()).toMatchObject({ kind: "row", pageKey: "takeHome" });
    const pay = incomeEntry(["accounts", "budget", "tax"]);
    expect(pay?.kind === "group" ? pay.pages.map((p) => p.key) : []).toEqual(["takeHome", "tax"]);
  });
});

const listsGroupExpenses = (pages: Array<string>, features: ReadonlyArray<FeatureKey> | null) =>
  moreEntries(pages, { features }).some(
    (e) => e.kind === "group" && e.pages.some((page) => page.key === "splitCosts"),
  );

describe("Group expenses in More", () => {
  it("is there only once it is open and the person has picked it", () => {
    expect(listsGroupExpenses(["budget", "splitCosts"], FEATURE_KEYS)).toBe(true);
    expect(listsGroupExpenses(["budget"], FEATURE_KEYS)).toBe(false);
    expect(listsGroupExpenses(["budget", "splitCosts"], ["budget"])).toBe(false);
    expect(listsGroupExpenses(["budget", "splitCosts"], null)).toBe(false);
  });
});

const incomePages = (pages: Array<string>, features: ReadonlyArray<FeatureKey> | null) =>
  moreEntries(pages, { features }).flatMap((e) =>
    e.kind === "group" && e.key === "taxAndPay" ? e.pages.map((p) => p.key) : [],
  );

describe("Business in More", () => {
  it("is in the Income group only once it is open and the person has picked it", () => {
    expect(incomePages(["business"], FEATURE_KEYS)).toEqual(["takeHome", "business"]);
    expect(incomePages(["budget"], FEATURE_KEYS)).toEqual([]);
    expect(incomePages(["business"], ["pay"])).toEqual([]);
    expect(incomePages(["business"], null)).toEqual([]);
  });
});

describe("groupHolding", () => {
  // The default pages: Savings and retirement, and Debt and borrowing, are groups; Pay is one row.
  const entries = moreEntries(null);

  it("names the group a page is in", () => {
    expect(groupHolding(entries, "pension")).toBe("savingsAndPension");
    expect(groupHolding(entries, "mortgage")).toBe("borrowing");
  });

  it("is null for a page that is a row of its own, or no page", () => {
    expect(groupHolding(entries, "takeHome")).toBeNull();
    expect(groupHolding(entries, "accounts")).toBeNull();
    expect(groupHolding(entries, null)).toBeNull();
  });
});

describe("moreFooterEntries", () => {
  it("lists Accounts first", () => {
    expect(moreFooterEntries().map((page) => page.key)).toEqual([
      "accounts",
      "tools",
      "learn",
      "moneyHelp",
      "settings",
      "imports",
    ]);
  });

  it("lists the phone's own Imports last, after web's footer rows, in Connect AI's area", () => {
    const imports = moreFooterEntries().at(-1);
    expect(imports).toMatchObject({
      key: "imports",
      label: "Imports",
      webRoute: "/app/imports",
    });
    expect(footerKeys(["pay"])).not.toContain("imports");
    expect(footerKeys(["connectAi"]).at(-1)).toBe("imports");
  });

  it("outside the UK leaves the UK-only pages out", () => {
    const chosen = withSectionSwitches([], { tax: true, landlord: true, invoicing: true });
    const keys = (country: string) =>
      moreEntries(chosen, { country }).flatMap((e) =>
        e.kind === "group" ? e.pages.map((p) => p.key) : [e.pageKey],
      );
    expect(keys("GB")).toEqual(expect.arrayContaining(["tax", "pension", "invoicing"]));
    expect(keys("IE")).toEqual(expect.arrayContaining(["savings", "debt", "invoicing"]));
    for (const ukOnly of ["tax", "pension", "retirement"]) {
      expect(keys("IE")).not.toContain(ukOnly);
    }
    const footer = moreFooterEntries({ country: "IE" });
    expect(footer.map((page) => page.key)).not.toContain("calculators");
  });
});

describe("isMoreRowListed by country", () => {
  it("a page the country does not have has no row, in the groups or the footer", () => {
    const pages = ["pension", "tax"];
    for (const key of ["pension", "retirement", "tax", "tools", "learn"]) {
      expect(isMoreRowListed(key, pages, { country: "GB" })).toBe(true);
      expect(isMoreRowListed(key, pages, { country: "IE" })).toBe(false);
    }
    expect(isMoreRowListed("settings", pages, { country: "IE" })).toBe(true);
  });
});

describe("featureGroups", () => {
  it("adds the phone's own Imports to web's groups, last", () => {
    const groups = featureGroups(["budget", "savings", "debt", "mortgage"]);
    expect(groups.map((group) => [group.label, group.pages.map((page) => page.label)])).toEqual([
      ["Everyday", ["Home", "Accounts", "Budget", "Income", "Savings"]],
      ["Debt and borrowing", ["Cards and loans", "Mortgage", "Mortgage estimates"]],
      ["Tools and guides", ["Calculators", "Money guides", "Where to get help with money"]],
      ["Your account", ["Profile", "Settings", "Imports"]],
    ]);
  });

  it("a tile for an area left with one page opens that page", () => {
    const [everyday] = featureGroups([]);
    expect(everyday?.pages.map((page) => page.key)).toContain("takeHome");
  });

  it("outside the UK has no group of UK guides and tools", () => {
    const groups = featureGroups([], { country: "IE" });
    expect(groups.map((group) => group.key)).not.toContain("toolsAndGuides");
  });
});
