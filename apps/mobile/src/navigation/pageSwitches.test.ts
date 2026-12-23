import { FEATURE_KEYS, withSectionSwitches } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { findMorePage } from "./navItems";
import { groupHolding, isMoreRowListed, moreEntries, moreFooterEntries } from "./pageSwitches";

// Web's own drawer is compared over every combination by apps/web's mobileNavParity.test.tsx; these
// pin what only the app adds: the page a collapsed row opens, and its footer.
describe("pageSwitches", () => {
  it("with nothing stored lists the default groups, Self Assessment absent", () => {
    expect(moreEntries(undefined).map((e) => [e.kind, e.key])).toEqual([
      ["group", "savingsAndPension"],
      ["group", "borrowing"],
    ]);
  });

  it("with Self Assessment and the invoicing switch on, Income's group holds both", () => {
    const list = withSectionSwitches([], { tax: true, invoicing: true });
    const pay = moreEntries(list)[0];
    expect(pay).toEqual({
      kind: "group",
      key: "taxAndPay",
      label: "Income",
      pages: [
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
    // Debt only: "Debt and borrowing" (collapseTo group) opening Cards and loans. A bar without
    // Savings (a default tab since 12 Dec 2026), so its row shows.
    const [savings, borrowing] = moreEntries(
      ["savings", "debt"],
      new Set(["budget", "takeHome", "pension"]),
    );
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

  it("drops the pages currently on the tab bar and shows replaced defaults in More", () => {
    const entries = moreEntries(undefined, new Set(["debt", "pension", "mortgage"]));
    // Accounts is a footer row (MORE_FOOTER), not a page group (owner, 12 Dec 2026).
    expect(entries.map((entry) => [entry.kind, entry.key])).toEqual([
      ["row", "budget"],
      ["row", "taxAndPay"],
      ["group", "savingsAndPension"],
    ]);
    expect(entries[1]).toEqual({
      kind: "row",
      key: "taxAndPay",
      label: "Income",
      icon: "calculator",
      webRoute: "/app/take-home",
      pageKey: "takeHome",
    });
    const savingsAndPension = entries[2];
    if (savingsAndPension?.kind !== "group") {
      throw new Error("expected savingsAndPension group");
    }
    expect(savingsAndPension.pages.map((p) => p.key)).toEqual(["savings", "retirement"]);
  });

  it("when Tax is a tab, Income keeps its Income page and Work log and invoicing in More", () => {
    const entries = moreEntries(
      ["accounts", "budget", "tax", "invoicing"],
      new Set(["tax", "accounts", "budget"]),
    );
    expect(entries).toEqual([
      {
        kind: "group",
        key: "taxAndPay",
        label: "Income",
        pages: [
          {
            key: "takeHome",
            label: "Income",
            icon: "calculator",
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
      },
    ]);
  });

  it("shows Work log and invoicing under Income by the invoicing switch alone (owner, 16 Dec 2026)", () => {
    expect(
      moreEntries(["accounts", "budget", "debt", "savings", "pension", "mortgage", "invoicing"])[0],
    ).toEqual({
      kind: "group",
      key: "taxAndPay",
      label: "Income",
      pages: [
        {
          key: "invoicing",
          label: "Work log and invoicing",
          icon: "clipboard-list",
          webRoute: "/app/invoicing",
        },
      ],
    });
    // Self-employed main work no longer brings it, and nor does Self Assessment alone.
    expect(
      moreEntries(undefined, undefined, { selfEmployed: true }).some((e) => e.key === "taxAndPay"),
    ).toBe(false);
    const withTax = moreEntries(["accounts", "budget", "tax"], undefined, { selfEmployed: true });
    const pay = withTax.find((e) => e.key === "taxAndPay");
    expect(pay?.kind === "group" ? pay.pages.map((p) => p.key) : []).toEqual(["tax"]);
  });
});

const listsGroupExpenses = (pages: Array<string>, features: ReadonlyArray<FeatureKey> | null) =>
  moreEntries(pages, new Set(), { features }).some((e) => e.kind === "group" && e.key === "budget");

describe("Group expenses in More", () => {
  it("is there only once it is open and the person has picked it", () => {
    expect(listsGroupExpenses(["budget", "splitCosts"], FEATURE_KEYS)).toBe(true);
    expect(listsGroupExpenses(["budget"], FEATURE_KEYS)).toBe(false);
    expect(listsGroupExpenses(["budget", "splitCosts"], ["budget"])).toBe(false);
    expect(listsGroupExpenses(["budget", "splitCosts"], null)).toBe(false);
  });
});

const incomePages = (pages: Array<string>, features: ReadonlyArray<FeatureKey> | null) =>
  moreEntries(pages, new Set(), { features }).flatMap((e) =>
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
  const entries = moreEntries(null, new Set());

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
  it("lists Accounts first with the default tabs", () => {
    expect(moreFooterEntries().map((page) => page.key)).toEqual([
      "accounts",
      "settings",
      "whatYouUse",
      "connectAi",
      "tools",
      "learn",
      "moneyHelp",
      "imports",
    ]);
  });

  it("lists the phone's own Imports last, after web's footer rows, in Connect AI's area", () => {
    const imports = moreFooterEntries().at(-1);
    expect(imports).toMatchObject({
      key: "imports",
      label: "Imports",
      webRoute: "/app/imports",
      comingSoon: false,
    });
    expect(moreFooterEntries(undefined, { features: ["pay"] }).at(-1)).toMatchObject({
      key: "imports",
      comingSoon: true,
    });
    expect(moreFooterEntries(undefined, { features: ["connectAi"] }).at(-1)).toMatchObject({
      key: "imports",
      comingSoon: false,
    });
  });

  it("leaves Accounts out when it is a picked tab, as web's drawer footer does", () => {
    expect(
      moreFooterEntries(new Set(["accounts", "budget", "takeHome"])).map((p) => p.key),
    ).toEqual(["settings", "whatYouUse", "connectAi", "tools", "learn", "moneyHelp", "imports"]);
  });

  it("outside the UK leaves the UK-only pages out, never marked as coming soon", () => {
    const chosen = withSectionSwitches([], { tax: true, landlord: true, invoicing: true });
    const keys = (country: string) =>
      moreEntries(chosen, new Set(), { country }).flatMap((e) =>
        e.kind === "group" ? e.pages.map((p) => p.key) : [e.pageKey],
      );
    expect(keys("GB")).toEqual(expect.arrayContaining(["tax", "pension", "invoicing"]));
    expect(keys("IE")).toEqual(expect.arrayContaining(["savings", "debt", "invoicing"]));
    for (const ukOnly of ["tax", "pension", "retirement"]) {
      expect(keys("IE")).not.toContain(ukOnly);
    }
    const footer = moreFooterEntries(new Set(), { country: "IE" });
    expect(footer.map((page) => page.key)).not.toContain("calculators");
    expect(footer.every((page) => !page.comingSoon)).toBe(true);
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
