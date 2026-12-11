// @vitest-environment node

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { REGION_ASSUMPTION_LABEL } from "~/utils/taxTrapCopy";
import {
  FINISH_LABEL,
  FINISH_TO_BUDGET_LABEL,
  NOTHING_ADDED,
  SAVED_NOTES,
  SECTIONS_TITLE,
  SKIPPED,
} from "./components/FinishSummary/FinishSummary";
import { SAVE_AND_EXIT_ERROR } from "./draft";
import { FINISH_ERROR, PARTIAL_FINISH_ERROR } from "./useFinishOnboarding";

/**
 * The mobile app's setup says what web's onboarding says (E12 S15, plan 9.10i): the setup screen,
 * the Home setup checklist, the home equity line and the Budget setup wizard's first steps. The
 * app keeps its words in `apps/mobile/src/copy/onboarding.ts`; this test, run by web's suite so a
 * web-only change fails at once, pins them to web's exported constants and to the words web writes
 * inline (found in the component source, whitespace folded). The mobile file sits outside this
 * project, so it is loaded by path (as `budgetCopyParity.test.tsx`).
 *
 * Deliberate differences: "in this browser tab" reads "on this phone", and web's "dashboard" is
 * the app's Home, so "Finish and open dashboard" reads "Finish and open Home". The app's own words
 * (a setup that needs a connection, an add that did not save, the short Hide label) have no web
 * counterpart and are not checked here.
 */
const MOBILE_SRC = new URL("../../../../mobile/src/", import.meta.url);

type Words = Record<string, string>;
type Options = ReadonlyArray<{ value: string; label: string; description?: string }>;
interface MobileOnboarding {
  HEADER: Words;
  STEPPER: Words & { stepOf(step: number, total: number): string };
  STEP_ACTIONS: Words;
  LIVE_SUMMARY: Words;
  INCOME: Words;
  EMPLOYMENT_OPTIONS: Options;
  INCOME_MODE_OPTIONS: Options;
  REGION_OPTIONS: Options;
  STUDENT_LOAN_OPTIONS: Options;
  HOUSING: Words;
  HOUSING_OPTIONS: Options;
  COST_FIELD: Record<string, { label: string; hint: string }>;
  HOME_EQUITY: Words;
  SAVINGS: Words;
  REVIEW: Words & {
    editGroup(title: string): string;
    missingLine(missing: string): string;
    aMonth(amount: string): string;
    savedNotes: Words;
  };
  REVIEW_ROWS: Words;
  REVIEW_HOUSING_COST: Words;
  SAVE_ERRORS: Words;
  CHECKLIST: Words & {
    next(label: string): string;
    notForMeLabel(label: string): string;
    ringValue(done: number, total: number): string;
  };
  WIZARD: Words & { welcomePoints: ReadonlyArray<string>; stepOf(s: number, t: number): string };
}

async function load(): Promise<MobileOnboarding> {
  const mobile: MobileOnboarding = await import(
    /* @vite-ignore */ fileURLToPath(new URL("copy/onboarding.ts", MOBILE_SRC))
  );
  return mobile;
}

/** A web source file with every run of whitespace folded to one space. */
const source = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8").replaceAll(/\s+/g, " ");

const component = (name: string) => source(`./components/${name}/${name}.tsx`);
const header = component("OnboardingHeader");
const stepFrame = component("StepFrame");
const income = component("IncomeStep");
// The housing answers live in profileOptions, shared with the change review.
const housing = `${component("HousingStep")} ${source("../settings/profileOptions.ts")}`;
const savings = component("SavingsDebtStep");
const liveSummary = component("LiveSummaryBar");
const finish = component("FinishSummary");
const checklist = source("../dashboard/components/SetupChecklist/SetupChecklist.tsx");
const dashboard = source("../dashboard/components/HomeDashboard/HomeDashboard.tsx");
const snapshotCopy = source("../snapshot/snapshotCopy.ts");
const equity = source("../mortgage/components/HomeEquityLine/HomeEquityLine.tsx");
const wizard = source("../budget/components/BudgetSetupWizard/BudgetSetupWizard.tsx");
const engine = source("../../../../../packages/finance-engine/src/onboarding.ts");

/** The app's words as web writes them: its two deliberate differences put back. */
const asWeb = (text: string) =>
  text
    .replaceAll("on this phone", "in this browser tab")
    .replaceAll("Finish and open Home", "Finish and open dashboard");

/** Each string must appear in the source as written, quoted or as JSX text. */
function expectAllIn(text: string, strings: ReadonlyArray<string>) {
  expect(strings.filter((s) => !text.includes(s))).toEqual([]);
}

const optionWords = (options: Options) =>
  options.flatMap((o) => (o.description ? [o.label, o.description] : [o.label]));

describe("the mobile setup says what web's onboarding says", () => {
  it("the header and step actions", async () => {
    const m = await load();
    expectAllIn(header, Object.values(m.HEADER));
    expectAllIn(stepFrame, Object.values(m.STEP_ACTIONS));
  });

  it("the income step and its options", async () => {
    const m = await load();
    expectAllIn(income, [
      ...Object.values(m.INCOME),
      ...optionWords(m.EMPLOYMENT_OPTIONS),
      ...optionWords(m.INCOME_MODE_OPTIONS),
      ...optionWords(m.REGION_OPTIONS),
      ...optionWords(m.STUDENT_LOAN_OPTIONS),
    ]);
  });

  it("the housing step, its answers and the equity line", async () => {
    const m = await load();
    expectAllIn(housing, [
      ...Object.values(m.HOUSING),
      ...optionWords(m.HOUSING_OPTIONS),
      ...Object.values(m.COST_FIELD).flatMap((f) => [f.label, f.hint]),
    ]);
    expectAllIn(equity, Object.values(m.HOME_EQUITY));
  });

  it("the savings step and the live summary", async () => {
    const m = await load();
    expectAllIn(savings, Object.values(m.SAVINGS));
    const { regionAssumption, ...labels } = m.LIVE_SUMMARY;
    expect(regionAssumption).toBe(REGION_ASSUMPTION_LABEL);
    expectAllIn(`${liveSummary} ${engine}`, Object.values(labels));
  });

  it("the review, with web's constants and the two deliberate differences", async () => {
    const { REVIEW, REVIEW_ROWS, REVIEW_HOUSING_COST } = await load();
    expect(asWeb(REVIEW.finish)).toBe(FINISH_LABEL);
    expect(REVIEW.finishToBudget).toBe(FINISH_TO_BUDGET_LABEL);
    expect(REVIEW.sectionsTitle).toBe(SECTIONS_TITLE);
    expect(REVIEW.nothingAdded).toBe(NOTHING_ADDED);
    expect(REVIEW.skipped).toBe(SKIPPED);
    expect(asWeb(REVIEW.savedNotes.partial)).toBe(SAVED_NOTES.partial);
    expect(asWeb(REVIEW.savedNotes.unconfirmed)).toBe(SAVED_NOTES.unconfirmed);
    expectAllIn(finish, [
      REVIEW.title,
      REVIEW.edit,
      REVIEW.editIncome,
      REVIEW.saving,
      ...Object.values(REVIEW_ROWS),
      ...Object.values(REVIEW_HOUSING_COST),
    ]);
    // Web's templates, and the app's functions giving the same words.
    expect(finish).toContain("aria-label={`Edit ${group.title}`}");
    expect(REVIEW.editGroup("Housing")).toBe("Edit Housing");
    expect(finish).toContain("{summary.missingForFinish} to finish setting up.");
    expect(REVIEW.missingLine("Your income")).toBe("Your income to finish setting up.");
    expect(finish).toContain("`${formatCurrency(v)} a month`");
    expect(REVIEW.aMonth("£900")).toBe("£900 a month");
  });

  it("the save errors are web's, on this phone", async () => {
    const { SAVE_ERRORS } = await load();
    expect(asWeb(SAVE_ERRORS.finish)).toBe(FINISH_ERROR);
    expect(SAVE_ERRORS.partial).toBe(PARTIAL_FINISH_ERROR);
    expect(asWeb(SAVE_ERRORS.saveAndExit)).toBe(SAVE_AND_EXIT_ERROR);
    expect(source("./useFinishOnboarding.ts")).toContain(`"${SAVE_ERRORS.saved}"`);
  });

  it("the Home setup checklist", async () => {
    const { CHECKLIST } = await load();
    const { next, notForMeLabel, ringValue, hideShort, finishedBody, skipError, ...inline } =
      CHECKLIST;
    expectAllIn(
      checklist,
      Object.values(inline).filter((v): v is string => typeof v === "string"),
    );
    expect(checklist).toContain("Next: {nextStep.label}");
    expect(next("Budget")).toBe("Next: Budget");
    expect(checklist).toContain("aria-label={`Not for me, skip ${step.label}`}");
    expect(notForMeLabel("Budget")).toBe("Not for me, skip Budget");
    // Web's ProgressRing speaks `${value} of ${max}` by default.
    expect(ringValue(2, 5)).toBe("2 of 5");
    expect(snapshotCopy).toContain(`"${finishedBody}"`);
    expect(dashboard).toContain(`"${skipError}"`);
    expect(hideShort).toBe("Hide");
  });

  it("the Budget setup wizard's welcome and common items", async () => {
    const { WIZARD } = await load();
    const { welcomePoints, stepOf, addOne, addMany, addFailed, ...inline } = WIZARD;
    expectAllIn(wizard, [
      ...Object.values(inline).filter((v): v is string => typeof v === "string"),
      ...welcomePoints,
    ]);
    expect(wizard).toContain("valueDisplay={`Step ${stepIndex + 1} of ${steps.length}`}");
    expect(stepOf(1, 2)).toBe("Step 1 of 2");
    expect(wizard).toContain('`Add ${missingCommon.length === 1 ? "this item" : "these items"}`');
    expect([addOne, addMany]).toEqual(["Add this item", "Add these items"]);
    expect(addFailed).toMatch(/^We could not add/);
  });
});
