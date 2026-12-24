import type { MetaFunction } from "react-router";
import { describe, expect, it } from "vite-plus/test";
import { meta as dashboardMeta } from "./_index";
import { meta as accountDetailMeta } from "./app.accounts.$account";
import { meta as accountsMeta } from "./app.accounts._index";
import { meta as budgetMeta } from "./app.budget";
import { meta as debtMeta } from "./app.debt";
import { meta as mortgageMeta } from "./app.mortgage";
import { meta as mortgageEstimatesMeta } from "./app.mortgage-estimates";
import { meta as planMeta } from "./app.plan-a-change.$plan";
import { meta as plansMeta } from "./app.plan-a-change._index";
import { meta as profileMeta } from "./app.profile";
import { meta as retirementMeta } from "./app.retirement";
import { meta as selfAssessmentMeta } from "./app.self-assessment";
import { meta as settingsMeta } from "./app.settings";

const titleOf = (meta: MetaFunction, params: Record<string, string> = {}) =>
  (meta({ params } as Parameters<MetaFunction>[0]) as Array<{ title?: string }>).find(
    (tag) => tag.title,
  )?.title;

// Signed-in pages each name themselves in the browser tab (pre-release defect 11).
describe("signed-in page titles", () => {
  it.each<[string, MetaFunction, string, Record<string, string>?]>([
    ["/", dashboardMeta, "Your money | Flump"],
    ["/app/accounts", accountsMeta, "Accounts | Flump"],
    ["/app/accounts/:account", accountDetailMeta, "Account details | Flump"],
    ["/app/budget", budgetMeta, "Budget | Flump"],
    ["/app/debt", debtMeta, "Cards and loans | Flump"],
    ["/app/mortgage", mortgageMeta, "Mortgage | Flump"],
    ["/app/mortgage-estimates", mortgageEstimatesMeta, "Mortgage estimates | Flump"],
    ["/app/plan-a-change", plansMeta, "Plan a change | Flump"],
    ["/app/plan-a-change/new", planMeta, "New plan | Flump", { plan: "new" }],
    ["/app/plan-a-change/:plan", planMeta, "Plan a change | Flump"],
    ["/app/profile", profileMeta, "Profile | Flump"],
    ["/app/settings", settingsMeta, "Settings | Flump"],
    ["/app/retirement", retirementMeta, "Your retirement | Flump"],
    ["/app/self-assessment (and /app/tax)", selfAssessmentMeta, "Self Assessment | Flump"],
  ])("%s has a page-specific title", (_route, meta, title, params) => {
    expect(titleOf(meta, params)).toBe(title);
  });
});
