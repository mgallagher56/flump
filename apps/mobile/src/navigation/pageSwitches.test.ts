import { findMorePage } from "./navItems";
import {
  groupHolding,
  isPageEnabled,
  moreEntries,
  moreFooterEntries,
  sectionSwitchUpdate,
  withSectionSwitches,
} from "./pageSwitches";

// Web's own drawer is compared over every combination by apps/web's mobileNavParity.test.tsx; these
// pin what only the app adds: the page a collapsed row opens, and the list Profile writes.
describe("pageSwitches", () => {
  it("with nothing stored lists the default groups, Self Assessment absent", () => {
    expect(moreEntries(undefined).map((e) => [e.kind, e.key])).toEqual([
      ["group", "savingsAndPension"],
      ["group", "borrowing"],
    ]);
    expect(isPageEnabled(undefined, "tax")).toBe(false);
    expect(isPageEnabled([], "tax")).toBe(false);
    // The landlord and invoicing switches are opt-in too (owner, 16 Dec 2026).
    expect(isPageEnabled([], "landlord")).toBe(false);
    expect(isPageEnabled(undefined, "invoicing")).toBe(false);
    expect(isPageEnabled(["accounts", "invoicing"], "invoicing")).toBe(true);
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
          showWhen: "selfEmployedWork",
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

  it("switching Self Assessment on keeps the stored pages, and an empty list keeps the defaults", () => {
    expect(withSectionSwitches(["budget", "savings"], { tax: true })).toEqual([
      "budget",
      "savings",
      "tax",
    ]);
    expect(withSectionSwitches(["budget", "tax", "savings"], { tax: false })).toEqual([
      "budget",
      "savings",
    ]);
    // Empty means the default set; switching on must not switch Savings and the rest off.
    expect(withSectionSwitches([], { tax: true })).toEqual([
      "accounts",
      "budget",
      "debt",
      "savings",
      "pension",
      "mortgage",
      "tax",
    ]);
    expect(withSectionSwitches(undefined, { tax: false })).toEqual([
      "accounts",
      "budget",
      "debt",
      "savings",
      "pension",
      "mortgage",
    ]);
  });

  it("sets several switches at once, keeps those left out, and adds new ones in switch order", () => {
    // The tour's save: every switch given, the default mortgage turned off, two turned on.
    expect(
      withSectionSwitches([], { tax: false, mortgage: false, landlord: true, invoicing: true }),
    ).toEqual(["accounts", "budget", "debt", "savings", "pension", "landlord", "invoicing"]);
    // Left out of the choices: the stored landlord stays on.
    expect(withSectionSwitches(["budget", "landlord"], { invoicing: true })).toEqual([
      "budget",
      "landlord",
      "invoicing",
    ]);
    // Already on and chosen on again: listed once.
    expect(withSectionSwitches(["tax", "budget"], { tax: true })).toEqual(["budget", "tax"]);
  });

  it("writes Home's sections only for the switches that are pages, and only when the profile has them", () => {
    const profile = { enabledPages: ["budget"], dashboardWidgets: ["budget"] };
    expect(sectionSwitchUpdate(profile, { mortgage: true })).toEqual({
      enabledPages: ["budget", "mortgage"],
      dashboardWidgets: ["budget", "mortgage"],
    });
    // The two set-up leaves off when its figures are skipped come back on both lists.
    expect(sectionSwitchUpdate(profile, { debt: true })).toEqual({
      enabledPages: ["budget", "debt"],
      dashboardWidgets: ["budget", "debt"],
    });
    expect(sectionSwitchUpdate(profile, { pension: true })).toEqual({
      enabledPages: ["budget", "pension"],
      dashboardWidgets: ["budget", "pension"],
    });
    // Landlord and invoicing have no Home section: the section list is left alone.
    expect(sectionSwitchUpdate(profile, { landlord: true, invoicing: true })).toEqual({
      enabledPages: ["budget", "landlord", "invoicing"],
    });
    // Every Home section hidden: switching one on shows that one, not the default set (as web).
    expect(
      sectionSwitchUpdate({ enabledPages: ["budget"], dashboardWidgets: [] }, { debt: true }),
    ).toEqual({ enabledPages: ["budget", "debt"], dashboardWidgets: ["debt"] });
    // An older backend with no section list: none is invented.
    expect(sectionSwitchUpdate({ enabledPages: ["budget"] }, { tax: true })).toEqual({
      enabledPages: ["budget", "tax"],
    });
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
            showWhen: "selfEmployedWork",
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
          showWhen: "selfEmployedWork",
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
      "connectAi",
      "tools",
      "learn",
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
    ).toEqual(["settings", "connectAi", "tools", "learn", "imports"]);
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
