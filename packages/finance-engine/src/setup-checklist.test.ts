// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  buildSetupChecklistSteps,
  deriveSetupChecklistFlagsFromRows,
  selectSetupChecklistSteps,
} from "./setup-checklist.js";
import type { SetupChecklistInputs } from "./setup-checklist.js";

const NONE: SetupChecklistInputs = {
  hasAccounts: false,
  hasBudget: false,
  hasMortgageAccount: false,
  completedSteps: [],
};
const complete = (patch: Partial<SetupChecklistInputs>) =>
  buildSetupChecklistSteps({ ...NONE, ...patch })
    .filter((step) => step.isComplete)
    .map((step) => step.key);

describe("the set-up checklist", () => {
  it("lists the steps in order, each opening its own page", () => {
    const steps = buildSetupChecklistSteps(NONE);
    expect(steps.map((step) => [step.key, step.href])).toEqual([
      ["budget", "/app/budget"],
      ["accounts", "/app/accounts"],
      ["savings", "/app/savings"],
      ["pension", "/app/pension"],
      ["mortgage", "/app/mortgage"],
      ["tax", "/app/self-assessment"],
    ]);
    for (const step of steps) {
      expect(step.label, step.key).toMatch(/\S/);
      expect(step.description, step.key).toMatch(/\S/);
      expect(step.actionLabel, step.key).toMatch(/\S/);
    }
  });

  it.each([
    ["budget", { hasBudget: true }],
    ["accounts", { hasAccounts: true }],
    ["savings", { hasSavings: true }],
    ["pension", { hasPension: true }],
    ["mortgage", { hasMortgageAccount: true }],
    ["tax", { hasTax: true }],
  ] as const)(
    "completes %s from its own rows, or when marked done, and no other step",
    (key, patch) => {
      expect(complete({})).toEqual([]);
      expect(complete(patch)).toEqual([key]);
      expect(complete({ completedSteps: [key] })).toEqual([key]);
    },
  );

  it("shows every step when no pages are chosen, and none for an empty choice", () => {
    expect(selectSetupChecklistSteps(NONE)).toHaveLength(6);
    expect(selectSetupChecklistSteps({ ...NONE, enabledPages: [] })).toEqual([]);
  });
});

const flags = (patch: Partial<Parameters<typeof deriveSetupChecklistFlagsFromRows>[0]>) => {
  const all = deriveSetupChecklistFlagsFromRows({
    accounts: [],
    budgetEntries: [],
    completedSteps: [],
    ...patch,
  });
  return Object.entries(all)
    .filter(([, isSet]) => isSet)
    .map(([name]) => name);
};

describe("the checklist's flags from saved rows", () => {
  it.each([
    ["nothing saved", {}, []],
    ["a current account", { accounts: [{ type: "Current" }] }, ["hasAccounts"]],
    ["savings", { accounts: [{ type: "Saving" }] }, ["hasAccounts", "hasSavings"]],
    ["investments", { accounts: [{ type: "Investment" }] }, ["hasAccounts", "hasSavings"]],
    ["a pension", { accounts: [{ type: "Pension" }] }, ["hasAccounts", "hasPension"]],
    ["a mortgage", { accounts: [{ type: "Mortgage" }] }, ["hasAccounts", "hasMortgageAccount"]],
    ["a budget entry", { budgetEntries: [{}] }, ["hasBudget"]],
    ["the budget step done", { completedSteps: ["budget"] }, ["hasBudget"]],
    ["the pension step done", { completedSteps: ["pension"] }, ["hasPension"]],
    ["a tax record this year", { currentTaxYearRecordsCount: 1 }, ["hasTax"]],
    ["no tax record this year", { currentTaxYearRecordsCount: 0 }, []],
  ])("%s", (_name, rows, expected) => {
    expect(flags(rows)).toEqual(expected);
  });
});
