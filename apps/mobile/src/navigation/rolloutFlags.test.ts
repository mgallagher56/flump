import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { isPageShown, moreEntries, moreFooterEntries } from "./pageSwitches";
import { enabledPhoneTabKeys, isPhoneTabEnabled, resolveMobilePhoneTabs } from "./phoneTabs";
import { isQuickActionAvailable, resolveMobileQuickActions } from "./quickActions";

/** Every rollout flag on except the ones named. */
const openAllBut = (...closed: Array<FeatureKey>): Array<FeatureKey> =>
  FEATURE_KEYS.filter((key) => !closed.includes(key));

const ALL_PAGES = ["accounts", "budget", "debt", "savings", "pension", "mortgage", "tax"];
const NO_BAR: ReadonlySet<string> = new Set();
const keysOf = (entries: ReturnType<typeof moreEntries>) =>
  entries.flatMap((entry) =>
    entry.kind === "group" ? entry.pages.map((page) => page.key) : [entry.pageKey],
  );

// The phone follows the rollout flags as web's menus do (apps/web navConfig): a page shows only
// when the person chose it and its area is open, and unknown flags (null) leave everything as is.
describe("rollout flags in the phone's navigation", () => {
  it("leaves More, the tabs and quick actions as they are while every area is open or unknown", () => {
    const profile = { enabledPages: ALL_PAGES, quickActions: null, phoneTabs: null };
    expect(moreEntries(ALL_PAGES, NO_BAR, { features: openAllBut() })).toEqual(
      moreEntries(ALL_PAGES, NO_BAR, { features: null }),
    );
    expect(resolveMobilePhoneTabs(profile, openAllBut())).toEqual(resolveMobilePhoneTabs(profile));
    expect(resolveMobileQuickActions(profile, openAllBut())).toEqual(
      resolveMobileQuickActions(profile),
    );
  });

  it("drops a chosen page whose area is closed, keeping the choice for when it opens", () => {
    const facts = { features: openAllBut("debt", "pay", "selfAssessment") };
    expect(isPageShown(ALL_PAGES, "debt", facts)).toBe(false);
    expect(isPageShown(ALL_PAGES, "mortgage", facts)).toBe(true);
    const shown = keysOf(moreEntries(ALL_PAGES, NO_BAR, facts));
    expect(shown).not.toContain("debt");
    expect(shown).not.toContain("takeHome");
    expect(shown).not.toContain("tax");
    expect(shown).toContain("mortgage");
  });

  it("drops the footer tiles for closed areas, Settings always kept", () => {
    const keys = moreFooterEntries(NO_BAR, {
      features: openAllBut("accountsList", "connectAi", "calculators"),
    }).map((page) => page.key);
    expect(keys).toEqual(["settings"]);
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
});
