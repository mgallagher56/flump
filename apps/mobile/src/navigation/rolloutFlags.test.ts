import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import {
  isMoreRowListed,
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
const keysOf = (entries: ReturnType<typeof moreEntries>) =>
  entries.flatMap((entry) =>
    entry.kind === "group" ? entry.pages.map((page) => page.key) : [entry.pageKey],
  );

// The phone follows the rollout flags as web's menus do (apps/web navConfig): a page the person
// chose stays chosen while its area is closed. Web lists it marked "Coming soon"; the phone leaves
// it out, since both app stores turn down unfinished parts. Unknown flags (null) leave everything.

describe("rollout flags in the phone's navigation", () => {
  it("leaves More, the tabs and quick actions as they are while every area is open or unknown", () => {
    const profile = { enabledPages: ALL_PAGES, quickActions: null, phoneTabs: null };
    expect(
      moreEntries(ALL_PAGES, { features: openAllBut("splitCosts", "yearPlan", "plans") }),
    ).toEqual(moreEntries(ALL_PAGES, { features: null }));
    expect(resolveMobilePhoneTabs(profile, openAllBut())).toEqual(resolveMobilePhoneTabs(profile));
    expect(resolveMobileQuickActions(profile, openAllBut())).toEqual(
      resolveMobileQuickActions(profile),
    );
  });

  it("leaves a chosen page whose area is closed out of More, and only that page", () => {
    const facts = {
      features: openAllBut("debt", "pay", "pension", "splitCosts", "yearPlan", "plans"),
    };
    expect(isPageShown(ALL_PAGES, "debt", facts)).toBe(false);
    const all = keysOf(moreEntries(ALL_PAGES, { features: null }));
    const closed = ["takeHome", "pension", "debt"];
    expect(all).toEqual(expect.arrayContaining(closed));
    expect(keysOf(moreEntries(ALL_PAGES, facts))).toEqual(
      all.filter((key) => !closed.includes(key)),
    );
    // The tablet header asks the same question, so a page with no row keeps its Back.
    expect(isMoreRowListed("debt", ALL_PAGES, facts)).toBe(false);
    expect(isMoreRowListed("mortgage", ALL_PAGES, facts)).toBe(true);
    // The choice is kept: the page is back once its area opens.
    expect(
      keysOf(moreEntries(ALL_PAGES, { features: openAllBut("splitCosts", "yearPlan", "plans") })),
    ).toEqual(all);
  });

  it("lists Year plan, Plan a change and Group expenses under Budget only once open, never as coming soon", () => {
    const budgetOf = (features: Array<FeatureKey> | null) =>
      moreEntries(ALL_PAGES, { features })[0];
    expect(budgetOf(null)).toMatchObject({ kind: "row", pageKey: "budget" });
    expect(budgetOf(openAllBut("splitCosts", "yearPlan", "plans"))).toMatchObject({
      kind: "row",
      pageKey: "budget",
    });
    expect(budgetOf(openAllBut("splitCosts"))).toMatchObject({
      kind: "group",
      pages: [
        { key: "budget" },
        { key: "yearPlan", label: "Year plan" },
        { key: "plans", label: "Plan a change" },
      ],
    });
    const open = moreEntries(ALL_PAGES, { features: openAllBut() });
    expect(open[0]).toMatchObject({
      kind: "group",
      key: "budget",
      pages: [
        { key: "budget" },
        { key: "yearPlan" },
        { key: "plans" },
        { key: "splitCosts", label: "Group expenses" },
      ],
    });
  });

  it("never lists a page the person did not choose, open or not", () => {
    const shown = keysOf(moreEntries(["budget"], { features: openAllBut("debt") }));
    expect(shown).not.toContain("debt");
    expect(shown).not.toContain("savings");
  });

  it("leaves out footer tiles for closed areas, never Settings", () => {
    const features = openAllBut("accountsList", "connectAi", "calculators");
    // The phone's own Imports follows Connect AI's area.
    expect(moreFooterEntries({ features }).map((page) => page.key)).toEqual([
      "learn",
      "moneyHelp",
      "settings",
    ]);
    expect(isMoreRowListed("accounts", ALL_PAGES, { features })).toBe(false);
    expect(isMoreRowListed("settings", ALL_PAGES, { features })).toBe(true);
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
