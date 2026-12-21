// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PLAN_TO_AGE_LABEL, UNTIL_AGE_PREFIX } from "@flump/finance-engine/retirement";
import { describe, expect, it } from "vite-plus/test";
import { fillCurrencySlots } from "~/testUtils/currencySlots";

/**
 * The mobile Retirement screen says what web's Retirement page says (E12 S21, plan 9.10f). The
 * app keeps its words in `apps/mobile/src/copy/retirement.ts`; this test, run by web's suite so a
 * web-only change fails at once, pins them to web's own words in the page's components. The mobile
 * file sits outside this project, so it is loaded by path (as `pensionCopyParity.test.tsx`). Every
 * sentence with a figure, a date or a rule in it is the engine's on both, so none is pinned here.
 * The mobile-only words (the loading and error lines, the typed-input errors, the read-only
 * description and the website link) are pinned to their own text, so a change to them is seen.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Words = Record<string, string>;
interface MobileRetirement {
  RETIREMENT_PAGE: Words;
  ZONE: Words;
  COUNTED: Words;
  ASSUMPTIONS: Words;
  RULES: Words;
  MONEYHELPER: Words;
  PLAN_DETAILS: Words;
  ageInputError(min: number, max: number): string;
  extraMonthlyInputError(max: string): string;
  planDetailsSummary(plan: {
    retirementAge?: number | null;
    planToAge?: number | null;
    target?: { kind: "typed"; yearlyAmount: number } | { kind: "budget" } | null;
  }): string;
}

async function load(): Promise<MobileRetirement> {
  const words: MobileRetirement = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/retirement.ts", MOBILE_SRC))
  );
  return words;
}

/** A web source file with its whitespace collapsed, so a string split over lines still matches. */
const source = (path: string) =>
  fillCurrencySlots(readFileSync(new URL(path, import.meta.url), "utf8")).replaceAll(/\s+/g, " ");
const planner = source("./components/RetirementPlanner/RetirementPlanner.tsx");
const unused = source("./components/UnusedPensionSavings/UnusedPensionSavings.tsx");
const selfEmployed = source("./components/SelfEmployedPensions/SelfEmployedPensions.tsx");
const salaryNotSet = source("./components/WorkplaceSalaryNotSet/WorkplaceSalaryNotSet.tsx");
const moneyHelper = source(
  "../../../../../packages/ui/src/patterns/MoneyHelperGuidance/MoneyHelperGuidance.tsx",
);
const scenarioZone = source(
  "../../../../../packages/ui/src/patterns/ScenarioZone/ScenarioZone.tsx",
);
const conflictSource = source("../../services/conflict.ts");

describe("the mobile Retirement screen says what web's Retirement page says", () => {
  it("the page title and the hero's words", async () => {
    const { RETIREMENT_PAGE: p } = await load();
    // Web renamed the page "Your retirement" (feature review names, December 2026); the app's
    // title follows in its own change. Once it does, this fails: compare p.title again.
    expect(planner).toContain(`<PageHeader title="Your retirement"`);
    expect(p.title).toBe("Retirement plan");
    expect(planner).toContain(`estimateLabel="${p.estimateLabel}"`);
    expect(planner).toContain(`> ${p.addBirthYear} </Link>`);
    expect(planner).toContain(`> ${p.addPlanDetails} </a>`);
  });

  it("the mobile-only page words", async () => {
    const m = await load();
    const p = m.RETIREMENT_PAGE;
    // The profile page is the website's until its slice, so the link says so after web's words.
    expect(p.addBirthYearOnWebsite).toBe(`${p.addBirthYear} on the website`);
    expect(p.loading).toBe("Loading your retirement plan");
    expect(p.loadErrorHeading).toBe("We could not show your retirement plan");
    expect(m.ageInputError(44, 80)).toBe("Enter an age from 44 to 80.");
    expect(m.extraMonthlyInputError("£2,000")).toBe(
      "Enter a whole number of pounds from £0 to £2,000.",
    );
  });

  it("the plan details' closed summary says what web's says (choice E)", async () => {
    const m = await load();
    // Web builds the same three parts from the saved plan, in this order, and the same fallback.
    expect(planner).toContain("parts.push(`Retirement age ${plan.retirementAge}.`);");
    expect(planner).toContain("parts.push(`${untilAgeText(plan.planToAge)}.`);");
    expect(planner).toContain(
      "parts.push(`Target ${retirementWholePounds(plan.target.yearlyAmount)} a year.`);",
    );
    expect(planner).toContain(`parts.push("${m.PLAN_DETAILS.summaryBudgetTarget}");`);
    expect(planner).toContain(`: "${m.PLAN_DETAILS.summaryEmpty}";`);
    expect(planner).toContain('PLAN_DETAILS_KEY = "retirement.plan-details"');
    expect(
      m.planDetailsSummary({
        retirementAge: 62,
        planToAge: 90,
        target: { kind: "typed", yearlyAmount: 24_000 },
      }),
    ).toBe("Retirement age 62. Until age 90. Target £24,000 a year.");
  });

  it("the what-if zone: its title, inputs, choices and the empty result", async () => {
    const { ZONE: z } = await load();
    // The app's zone still says web's former words until its screen change (parity log, 9 Dec).
    expect(scenarioZone).toContain(`title = "${z.title}"`);
    expect(planner).toContain(`ESTIMATE_A_CHANGE_TITLE = "${z.tryTitle}"`);
    expect(planner).toContain(`showLabel="${z.tryShow}"`);
    expect(planner).toContain(`intro="${z.intro}"`);
    expect(planner).toContain(`UPDATE_DETAILS_LABEL = "${z.updateDetails}"`);
    expect(planner).toContain(`<ProjectionNotice lead="${z.noticeLead}" />`);
    expect(planner).toContain(`<SliderField label="${z.retirementAge}"`);
    expect(z.planToAge).toBe(PLAN_TO_AGE_LABEL);
    expect("planToAgeHelper" in z).toBe(false);
    expect(z.planToAgePrefix).toBe(UNTIL_AGE_PREFIX);
    expect(planner).toContain("<SliderField label={PLAN_TO_AGE_LABEL}");
    expect(planner).toContain("unitPrefix={`${UNTIL_AGE_PREFIX} `}");
    expect(planner).toContain("formatValue={untilAgeText}");
    expect(planner).toContain(`<SliderField label="${z.contribution}"`);
    expect(planner).toContain(`label="${z.qualifyingEarnings}"`);
    expect(planner).toContain(`term="${z.qualifyingEarningsTerm}"`);
    expect(planner).toContain(`<SliderField label="${z.extraMonthly}"`);
    expect(planner).toContain(`EXTRA_CONTRIBUTION_HELPER = "${z.extraMonthlyHelper}"`);
    expect(planner).toContain(`legend="${z.growthCase}"`);
    expect(planner).toContain(`legend="${z.taxFreeCash}"`);
    expect(planner).toContain(`{ value: "ufpls", label: "${z.ufpls}" }`);
    expect(planner).toContain(`{ value: "lumpSum", label: "${z.lumpSum}" }`);
    expect(planner).toContain(`emptyPrompt="${z.resultEmpty}"`);
  });

  it("Counted towards retirement, and the assumptions drawer's words and columns", async () => {
    const { COUNTED: c, ASSUMPTIONS: a } = await load();
    expect(planner).toContain(`title="${c.title}"`);
    expect(planner).toContain(`> ${c.info} </InfoTip>`);
    expect(planner).toContain(`<CollapsibleDrawer title="${a.title}"`);
    expect(planner).toContain(`CONTRIBUTION_BASIS_LINE = "${a.contributionBasis}"`);
    for (const column of [
      a.potsColumn,
      a.ageColumn,
      a.beforeTax,
      a.incomeTax,
      a.afterTax,
      a.housing,
      a.afterHousing,
    ]) {
      expect(planner).toContain(`> ${column} </Th>`);
    }
    expect(planner).toContain(`>${a.caseColumn}</th>`);
    expect(salaryNotSet).toContain(`> ${a.addSalary} </Link>`);
  });

  it("the two rule drawers: titles, headings and sources", async () => {
    const { RULES: r } = await load();
    expect(unused).toContain(`title="${r.unusedTitle}"`);
    expect(unused).toContain(`id={ihtId}> ${r.inheritanceTax} </h3>`);
    expect(unused).toContain(`id={thresholdsId}> ${r.thresholds} </h3>`);
    expect(unused).toContain(`id={incomeTaxId}> ${r.incomeTaxInherits} </h3>`);
    expect(unused).toContain(`> ${r.inheritanceTaxLink} <span`);
    expect(unused).toContain(`> ${r.inheritedPensionLink} <span`);
    expect(selfEmployed).toContain(`title="${r.selfEmployedTitle}"`);
    expect(selfEmployed).toContain(`> ${r.taxReliefLink} <span`);
  });

  it("the MoneyHelper line, the same for everyone", async () => {
    const { MONEYHELPER: h } = await load();
    expect(moneyHelper).toContain(`> ${h.sentence}{" "}`);
    expect(moneyHelper).toContain(`> ${h.link} <span`);
    expect(moneyHelper).toContain(`= "${h.url}"`);
  });

  it("Your plan details: the heading, description, every label and the save messages", async () => {
    const { PLAN_DETAILS: d } = await load();
    expect(planner).toContain(`title="${d.title}"`);
    expect(planner).toContain(`"${d.description}"`);
    expect(planner).toContain("description={PLAN_DETAILS_DESCRIPTION}");
    // Offline keeps the first sentence alone without "Save plan".
    expect(d.description.startsWith(d.readOnlyDescription)).toBe(true);
    expect(planner).toContain(`<SliderField label="${d.retirementAge}"`);
    expect(d.planToAge).toBe(PLAN_TO_AGE_LABEL);
    expect("planToAgeHelper" in d).toBe(false);
    expect(d.planToAgePrefix).toBe(UNTIL_AGE_PREFIX);
    expect(planner).toContain("> {PLAN_TO_AGE_LABEL} </label>");
    expect(planner).toContain("prefix={UNTIL_AGE_PREFIX}");
    expect(planner).toContain(`legend="${d.target}"`);
    expect(planner).toContain(`{ value: "typed", label: "${d.typedTarget}" }`);
    expect(planner).toContain(`aria-label="${d.typedTargetAriaLabel}"`);
    expect(planner).toContain(`{ value: "budget", label: "${d.budgetTarget}" }`);
    expect(planner).toContain(`>${d.noBudgetLines}</p>`);
    expect(planner).toContain(`{ value: "continues", label: "${d.continues}" }`);
    expect(planner).toContain(`{ value: "stops", label: "${d.stops}" }`);
    expect(planner).toContain(`> ${d.targetNote} </p>`);
    expect(planner).toContain(`> ${d.statePensionAge} </label>`);
    expect(planner).toContain(`> ${d.statePensionAgeLink} </a>`);
    expect(planner).toContain(`= "${d.statePensionAgeUrl}"`);
    expect(planner).toContain(`> ${d.forecast} </label>`);
    expect(planner).toContain(`> ${d.qualifyingYears} </label>`);
    expect(planner).toContain(`> ${d.growth} </span>`);
    for (const label of [d.lower, d.middle, d.higher, d.inflation]) {
      expect(planner).toContain(`"${label}",`);
    }
    expect(planner).toContain(`<CollapsibleDrawer title="${d.accounts}"`);
    expect(planner).toContain(`>${d.noAccounts}</p>`);
    expect(planner).toContain(`? "${d.saving}" : "${d.save}"`);
    expect(conflictSource).toContain(`"${d.conflict}"`);
    expect(d.saveFailed).toBe(
      "We could not save your retirement plan. Nothing has changed. Try again.",
    );
    // Web lists every account with a box ticked while it counts; offline on the phone says the
    // tick in words, so the words stand for exactly this state.
    expect(planner).toContain("{page.accounts.length === 0 ? (");
    expect(planner).toContain("checked={!excluded.has(account.id)}");
    expect([d.counted, d.leftOut]).toEqual(["Counted", "Left out"]);
  });
});
