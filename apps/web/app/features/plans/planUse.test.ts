import { PLAN_A_CHANGE, PLAN_USE } from "@flump/copy/planAChange";
import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntry } from "~/types/budget";
import {
  BUDGET_ROWS,
  CAR,
  CAR_CHANGE,
  PAY,
  PAY_STOP,
  PLAN_ID,
  PLAN_ROWS,
  RENT_CHANGE,
  RENT_UP,
  SAVER,
  SAVER_ACCOUNT,
} from "./plans.fixtures";
import { planUseStep } from "./planUse";

const linked = (id: string, over: Partial<BudgetEntry>) => ({
  ...PLAN_ROWS,
  budgetEntries: BUDGET_ROWS.map((row) => (row.id === id ? { ...row, ...over } : row)),
});
const about = (entryId: string) => ({ ...PAY_STOP, line: { entryId } });

const words = (link: keyof typeof PLAN_USE.goTo, to: string) => ({
  kind: "words",
  words: PLAN_USE.elsewhere[link],
  link: { to, label: PLAN_USE.goTo[link] },
});

describe("planUseStep", () => {
  it("goes to Budget with the two ids for a line it can add or edit", () => {
    expect(planUseStep(PLAN_ID, CAR_CHANGE, PLAN_ROWS)).toEqual({
      kind: "budget",
      to: `/app/budget?plan=${PLAN_ID}&change=${CAR}`,
    });
    expect(planUseStep(PLAN_ID, RENT_CHANGE, PLAN_ROWS)).toEqual({
      kind: "budget",
      to: `/app/budget?plan=${PLAN_ID}&change=${RENT_UP}`,
    });
  });

  it("sends a linked line to where its figure is kept", () => {
    const housing = { ...PAY_STOP, line: { link: "housing" as const } };
    expect(planUseStep(PLAN_ID, PAY_STOP, linked(PAY, { linkKind: "take_home" }))).toEqual(
      words("take_home", "/app/take-home"),
    );
    expect(planUseStep(PLAN_ID, housing, PLAN_ROWS)).toEqual(words("housing", "/app/budget"));
    expect(
      planUseStep(PLAN_ID, housing, { ...PLAN_ROWS, userProfile: { housingStatus: "mortgage" } }),
    ).toEqual(words("housing", "/app/mortgage"));
    const saver = { linkKind: "savings" as const, linkAccountId: SAVER_ACCOUNT };
    expect(planUseStep(PLAN_ID, about(SAVER), linked(SAVER, saver))).toEqual(
      words("savings", `/app/accounts/${SAVER_ACCOUNT}`),
    );
    expect(
      planUseStep(PLAN_ID, about(SAVER), linked(SAVER, { linkKind: "debt", linkAccountId: null })),
    ).toEqual(words("debt", "/app/accounts"));
  });

  it("says a line is gone, or is deleted on Budget rather than edited", () => {
    expect(planUseStep(PLAN_ID, about("gone"), PLAN_ROWS)).toEqual({
      kind: "words",
      words: PLAN_USE.gone,
      link: null,
    });
    const future = linked(SAVER, { startMonth: "2027-03" });
    expect(planUseStep(PLAN_ID, { ...about(SAVER), fromMonth: "2027-02" }, future)).toEqual({
      kind: "words",
      words: PLAN_USE.remove,
      link: { to: "/app/budget", label: PLAN_A_CHANGE.goToBudget },
    });
    const yearly = linked(RENT_CHANGE.line.entryId ?? "", { frequency: "annual", dueMonths: [1] });
    const monthly = { ...RENT_CHANGE, to: { amount: 200, frequency: "monthly" as const } };
    expect(planUseStep(PLAN_ID, monthly, yearly)).toEqual({
      kind: "words",
      words: PLAN_USE.newTiming,
      link: { to: "/app/budget", label: PLAN_A_CHANGE.goToBudget },
    });
  });
});
