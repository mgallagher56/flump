import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import {
  isPageInClosedArea,
  isPageShown,
  moreEntries,
  moreFooterEntries,
  pagesInOpenAreas,
} from "./pageSwitches";
import { enabledPhoneTabKeys, isPhoneTabEnabled, resolveMobilePhoneTabs } from "./phoneTabs";
import { isQuickActionAvailable, resolveMobileQuickActions } from "./quickActions";

/** Every rollout flag on except the ones named. */
const openAllBut = (...closed: Array<FeatureKey>): Array<FeatureKey> =>
  FEATURE_KEYS.filter((key) => !closed.includes(key));

/** Only the rollout flags named on. */
const onlyOpen = (...open: Array<FeatureKey>): Array<FeatureKey> => open;

const ALL_PAGES = [
  "accounts",
  "budget",
  "debt",
  "savings",
  "pension",
  "mortgage",
  "tax",
  "splitCosts",
];
const NO_BAR: ReadonlySet<string> = new Set();
const keysOf = (entries: ReturnType<typeof moreEntries>) =>
  entries.flatMap((entry) =>
    entry.kind === "group" ? entry.pages.map((page) => page.key) : [entry.pageKey],
  );

// The phone follows the rollout flags as web's menus do (apps/web navConfig): a page the person
// chose stays listed while its area is closed, marked "Coming soon" (owner choice, 16 December
// 2026), and unknown flags (null) leave everything as is.
const soonOf = (entries: ReturnType<typeof moreEntries>) =>
  entries.flatMap((entry) =>
    entry.kind === "group"
      ? entry.pages.flatMap((page) => (page.comingSoon ? [page.key] : []))
      : entry.comingSoon
        ? [entry.pageKey]
        : [],
  );

describe("rollout flags in the phone's navigation", () => {
  it("leaves More, the tabs and quick actions as they are while every area is open or unknown", () => {
    const profile = { enabledPages: ALL_PAGES, quickActions: null, phoneTabs: null };
    // Group expenses alone shows only once it is known to be open (below).
    expect(moreEntries(ALL_PAGES, NO_BAR, { features: openAllBut("splitCosts") })).toEqual(
      moreEntries(ALL_PAGES, NO_BAR, { features: null }),
    );
    expect(resolveMobilePhoneTabs(profile, openAllBut())).toEqual(resolveMobilePhoneTabs(profile));
    expect(resolveMobileQuickActions(profile, openAllBut())).toEqual(
      resolveMobileQuickActions(profile),
    );
  });

  it("keeps a chosen page whose area is closed in More, marked coming soon, and only that page", () => {
    const facts = { features: openAllBut("debt", "pay", "pension", "splitCosts") };
    expect(isPageShown(ALL_PAGES, "debt", facts)).toBe(false);
    expect(keysOf(moreEntries(ALL_PAGES, NO_BAR, facts))).toEqual(
      keysOf(moreEntries(ALL_PAGES, NO_BAR, { features: null })),
    );
    expect(soonOf(moreEntries(ALL_PAGES, NO_BAR, facts))).toEqual(["takeHome", "pension", "debt"]);
    // A Self Assessment still to come is listed so, and does not bring Work log with it.
    const noTax = moreEntries(ALL_PAGES, NO_BAR, { features: openAllBut("selfAssessment") });
    expect(soonOf(noTax)).toEqual(["tax"]);
    expect(keysOf(noTax)).not.toContain("invoicing");
    expect(soonOf(moreEntries(ALL_PAGES, NO_BAR, { features: openAllBut() }))).toEqual([]);
  });

  it("lists Group expenses under Budget only once it is open, never as coming soon", () => {
    const budgetOf = (features: Array<FeatureKey> | null) =>
      moreEntries(ALL_PAGES, NO_BAR, { features })[0];
    expect(budgetOf(null)).toMatchObject({ kind: "row", pageKey: "budget" });
    expect(budgetOf(openAllBut("splitCosts"))).toMatchObject({ kind: "row", pageKey: "budget" });
    const open = moreEntries(ALL_PAGES, NO_BAR, { features: openAllBut() });
    expect(open[0]).toMatchObject({
      kind: "group",
      key: "budget",
      pages: [{ key: "budget" }, { key: "splitCosts", label: "Group expenses" }],
    });
    // Budget on the tab bar leaves Group expenses in More.
    expect(
      keysOf(moreEntries(ALL_PAGES, new Set(["budget"]), { features: openAllBut() })),
    ).toContain("splitCosts");
  });

  it("never lists a page the person did not choose, open or not", () => {
    const shown = keysOf(moreEntries(["budget"], NO_BAR, { features: openAllBut("debt") }));
    expect(shown).not.toContain("debt");
    expect(shown).not.toContain("savings");
  });

  it("marks footer tiles for closed areas coming soon, Settings always open", () => {
    const tiles = moreFooterEntries(NO_BAR, {
      features: openAllBut("accountsList", "connectAi", "calculators"),
    }).map((page) => `${page.key}:${page.comingSoon ? "soon" : "open"}`);
    expect(tiles).toEqual([
      "accounts:soon",
      "settings:open",
      "whatYouUse:open",
      "connectAi:soon",
      "tools:soon",
      "learn:open",
      "moneyHelp:open",
      // The phone's own Imports follows Connect AI's area.
      "imports:soon",
    ]);
  });

  it("a closed Accounts tile stays even when Accounts was picked as a tab (the bar never shows it)", () => {
    const tiles = moreFooterEntries(new Set(["accounts"]), {
      features: openAllBut("accountsList"),
    }).map((page) => page.key);
    expect(tiles).toContain("accounts");
  });

  it("keeps a tab whose area is closed off the bar and out of the sidebar's list", () => {
    const features = openAllBut("budget", "pay");
    expect(isPhoneTabEnabled(ALL_PAGES, "takeHome", { features })).toBe(false);
    const tabs = resolveMobilePhoneTabs(
      { enabledPages: ALL_PAGES, phoneTabs: ["budget", "takeHome", "savings"] },
      features,
    );
    expect(tabs).not.toContain("budget");
    expect(tabs).not.toContain("takeHome");
    expect(enabledPhoneTabKeys({ enabledPages: ALL_PAGES }, features)).not.toContain("budget");
  });

  it("hides Work log while its area is closed, even for the self-employed", () => {
    const features = openAllBut("workLog");
    expect(isPhoneTabEnabled(ALL_PAGES, "invoicing", { selfEmployed: true, features })).toBe(false);
    expect(isQuickActionAvailable(ALL_PAGES, "logWork", { selfEmployed: true, features })).toBe(
      false,
    );
  });

  it("drops a quick action whose page or own area is closed", () => {
    expect(isQuickActionAvailable(ALL_PAGES, "checkIn", { features: openAllBut("checkIn") })).toBe(
      false,
    );
    expect(isQuickActionAvailable(ALL_PAGES, "addDebt", { features: openAllBut("debt") })).toBe(
      false,
    );
    expect(isQuickActionAvailable(ALL_PAGES, "addExpense", { features: openAllBut("debt") })).toBe(
      true,
    );
  });

  it("Home's setup checklist keeps only pages in open areas; unknown flags keep the list", () => {
    expect(pagesInOpenAreas(["budget", "savings"], { features: null })).toEqual([
      "budget",
      "savings",
    ]);
    expect(pagesInOpenAreas(null, { features: null })).toBeUndefined();
    expect(pagesInOpenAreas(["budget", "savings"], { features: ["pay", "budget"] })).toEqual([
      "budget",
    ]);
    expect(pagesInOpenAreas(null, { features: openAllBut("mortgage", "selfAssessment") })).toEqual([
      "accounts",
      "budget",
      "debt",
      "savings",
      "pension",
      "retirement",
    ]);
  });

  it("a flump://page link into a closed area counts as closed; unknown keys and Settings never do", () => {
    const early = { features: onlyOpen("pay", "budget") };
    expect(isPageInClosedArea("mortgage", early)).toBe(true);
    expect(isPageInClosedArea("mortgage-estimates", early)).toBe(true);
    expect(isPageInClosedArea("tools", early)).toBe(true);
    expect(isPageInClosedArea("takeHome", early)).toBe(false);
    expect(isPageInClosedArea("budget", early)).toBe(false);
    expect(isPageInClosedArea("settings", early)).toBe(false);
    expect(isPageInClosedArea("nonsense", early)).toBe(false);
    expect(isPageInClosedArea("mortgage", { features: null })).toBe(false);
  });
});
