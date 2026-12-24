import { addBudgetMonths } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { BUDGET_CHILDREN_CATEGORY, BUDGET_INCOME_CATEGORY } from "./budget-entry-names.js";
import { estimateChildBenefit, MAX_CHILD_BENEFIT_CHILDREN } from "./child-benefit.js";
import {
  leaveTypesFor,
  parentalLeaveInputFrom,
  selectParentalLeavePlan,
} from "./parental-leave-plan.js";
import type { ParentalLeaveChoices, ParentalLeavePlan } from "./parental-leave-plan.js";
import { selectPayPage } from "./pay-page.js";
import type { PayPage } from "./pay-page.js";
import type { PlanChange } from "./plan-change.js";
import { isPositive, isZeroOrMore, spendingLine } from "./plan-draft-parts.js";
import type { PickedLine } from "./plan-draft-parts.js";
import { canWorkOutNewPay } from "./plan-new-pay.js";
import type { UkTaxYear } from "./types.js";
import { childBenefitWeeksInTaxYear } from "./uk-hicbc.js";
import { UK_LEAVE_TYPES } from "./uk-parental-leave-rules.js";
import type { UkLeaveTypeId } from "./uk-parental-leave-rules.js";
import {
  getLatestSupportedUkTaxYear,
  getUkTaxYearForDate,
  isProvisionalUkTaxYear,
  isSupportedUkTaxYear,
} from "./uk-tax-year-calendar.js";

export const CHILD_PARENTS = ["mine", "second"] as const;
export type ChildParent = (typeof CHILD_PARENTS)[number];

/** The most changes the pay of both parents makes, so the form's other lines still fit a plan. */
export const MAX_LEAVE_CHANGES = 14;

export interface ChildLeave extends Omit<ParentalLeaveChoices, "type" | "startMonth"> {
  /** Null until the person picks. */
  type: UkLeaveTypeId | null;
}

/** How one parent's pay changes: worked out from the kind of leave, or typed. */
export interface ChildPay {
  line: PickedLine | null;
  /** Whether the line is shared, so its amount is more than this parent's. */
  joint: boolean;
  /** False when Flump cannot work the pay out, so the take-home is typed into `amount`. */
  worksOut: boolean;
  /** The second parent's pay before tax, a year. The person's own is the saved one. */
  salary: number | null;
  leave: ChildLeave;
  /** The month leave or the typed pay starts. */
  from: BudgetMonth | null;
  /** Pay month by month, worked out from the fields above. */
  plan: ParentalLeavePlan | null;
  amount: number | null;
  /** The last month of the typed pay. */
  to: BudgetMonth | null;
}

export interface HaveChildDraft {
  starter: "haveChild";
  /** False outside the UK, where every amount is typed and no UK rule shows. */
  ukRules: boolean;
  /** Null until the person picks. */
  whose: ChildParent | "both" | "neither" | null;
  mine: ChildPay;
  second: ChildPay;
  /** Whether the plan counts Child Benefit. Null until answered. */
  benefit: "yes" | "no" | null;
  children: number | null;
  /** The children Child Benefit is already paid for. */
  counted: number | null;
  /** Money for a child each month, typed outside the UK. */
  support: number | null;
  benefitFrom: BudgetMonth | null;
  childcare: number | null;
  childcareFrom: BudgetMonth | null;
  childcareTo: BudgetMonth | null;
  costs: number | null;
  costsMonth: BudgetMonth | null;
}

type ChildPayPart =
  | "Line"
  | "Salary"
  | "Type"
  | "From"
  | "Weeks"
  | "Allowance"
  | "Weeks1"
  | "Percent1"
  | "Weeks2"
  | "Percent2"
  | "Amount"
  | "To";

export type HaveChildField =
  | `${ChildParent}${ChildPayPart}`
  | "childNothing"
  | "whose"
  | "benefit"
  | "children"
  | "counted"
  | "support"
  | "benefitFrom"
  | "childcare"
  | "childcareFrom"
  | "childcareTo"
  | "childCosts"
  | "costsMonth";

export interface HaveChildWords {
  childBenefit: string;
  /** The same money outside the UK, where it has no UK name. */
  childSupport: string;
  childcare: string;
  childCosts: string;
}

const NO_LEAVE: ChildLeave = {
  type: null,
  weeksOff: null,
  employerPaysMore: false,
  employerPay: [
    { weeks: null, percent: null },
    { weeks: null, percent: null },
  ],
  statutoryOnTop: false,
  allowanceWeekly: null,
};

const NO_BENEFIT = {
  benefit: null,
  children: null,
  counted: null,
  support: null,
  benefitFrom: null,
};

const noPay = (worksOut: boolean): ChildPay => ({
  line: null,
  joint: false,
  worksOut,
  salary: null,
  leave: NO_LEAVE,
  from: null,
  plan: null,
  amount: null,
  to: null,
});

const canWorkOutLeavePay = (page: PayPage): boolean =>
  canWorkOutNewPay(page) && page.facts.pensionPercent !== null;

/** The form just opened, with nothing picked or typed. `page` is null when pay could not be read. */
export const emptyHaveChildDraft = (page: PayPage | null): HaveChildDraft => ({
  starter: "haveChild",
  ukRules: page?.worksOutPay === true,
  whose: null,
  mine: noPay(page !== null && canWorkOutLeavePay(page)),
  second: noPay(page?.worksOutPay === true),
  ...NO_BENEFIT,
  childcare: null,
  childcareFrom: null,
  childcareTo: null,
  costs: null,
  costsMonth: null,
});

/** Whether this parent's pay is part of the plan. */
export const childPayChanges = ({ whose }: HaveChildDraft, parent: ChildParent): boolean =>
  whose === "both" || whose === parent;

/** Whether take-home pay is typed: it cannot be worked out, or only before tax. */
export const isChildPayTyped = ({ worksOut, plan }: ChildPay): boolean =>
  !worksOut || plan?.basis === "before-tax";

/** Whether this parent's take-home pay during leave is worked out and shown month by month. */
export const showsChildLeavePay = (draft: HaveChildDraft, parent: ChildParent): boolean =>
  childPayChanges(draft, parent) && draft[parent].plan !== null && !isChildPayTyped(draft[parent]);

/** The leave with another kind picked: the weeks and pay of the kind before go. */
export const withChildLeaveType = (type: UkLeaveTypeId): ChildLeave => ({ ...NO_LEAVE, type });

/** The kinds of leave this parent's form lists. The second parent's pay is taken as from a job. */
export const childLeaveTypes = (page: PayPage, parent: ChildParent): Array<UkLeaveTypeId> =>
  leaveTypesFor(parent === "mine" ? page.facts.employmentType : "employed");

const isShared = (type: UkLeaveTypeId | null): boolean => type === "sharedParental";
const isMain = (type: UkLeaveTypeId | null): boolean =>
  type === "maternity" || type === "adoption" || type === "maternityAllowance";

/**
 * The weeks off and the paid weeks left to a parent on shared parental leave after the other's
 * weeks, or null when the two do not share. Shared parental leave and pay are what is left of the
 * 52 weeks off and 39 paid (https://www.gov.uk/shared-parental-leave-and-pay/what-youll-get).
 */
export function sharedWeeksLeft(
  draft: HaveChildDraft,
  parent: ChildParent,
): { off: number; paid: number } | null {
  const own = draft[parent].leave;
  const other = draft[parent === "mine" ? "second" : "mine"].leave;
  const goesSecond = isMain(other.type) || (isShared(other.type) && parent === "second");
  const counts = draft.whose === "both" && draft.mine.worksOut && draft.second.worksOut;
  if (!counts || !isShared(own.type) || !goesSecond || other.type === null) {
    return null;
  }
  const { maxWeeksOff, maxWeeksPaid } = UK_LEAVE_TYPES[other.type];
  const taken = other.weeksOff ?? 0;
  return {
    off: Math.max(0, maxWeeksOff - taken),
    paid: Math.max(0, maxWeeksPaid - taken),
  };
}

/** The most weeks off this parent can type. */
export function maxChildWeeksOff(draft: HaveChildDraft, parent: ChildParent): number {
  const { type } = draft[parent].leave;
  return type === null
    ? 0
    : Math.min(
        UK_LEAVE_TYPES[type].maxWeeksOff,
        sharedWeeksLeft(draft, parent)?.off ?? Number.POSITIVE_INFINITY,
      );
}

/** What a parent's worked-out pay takes as read about tax, such as a region that is not saved. */
export function childPayAssumptions(
  page: PayPage,
  draft: HaveChildDraft,
  parent: ChildParent,
): ReadonlyArray<string> {
  const { salary } = draft[parent];
  const pay = parent === "mine" ? page : isPositive(salary) ? secondPage(page, salary) : null;
  return pay?.takeHome.status === "known" ? (pay.takeHome.assumptions ?? []) : [];
}

const secondPage = (page: PayPage, salary: number): PayPage =>
  selectPayPage({
    profile: {
      employmentType: "employed",
      annualSalary: salary,
      taxRegion: page.facts.taxRegion,
      studentLoanPlans: [],
      pensionPercent: 0,
      isSalarySacrifice: false,
    },
    annualSalary: salary,
    taxYear: page.taxYear,
  });

function leavePlan(page: PayPage, draft: HaveChildDraft, parent: ChildParent) {
  const { worksOut, salary, leave, from } = draft[parent];
  const { type, weeksOff } = leave;
  if (!worksOut || type === null || from === null || !childPayChanges(draft, parent)) {
    return null;
  }
  if (weeksOff === null || weeksOff > maxChildWeeksOff(draft, parent)) {
    return null;
  }
  const pay = parent === "mine" ? page : isPositive(salary) ? secondPage(page, salary) : null;
  const paidWeeks = sharedWeeksLeft(draft, parent)?.paid;
  return pay === null
    ? null
    : selectParentalLeavePlan(
        pay,
        {
          ...parentalLeaveInputFrom({ ...leave, type, startMonth: from }),
          paidWeeks,
        },
        `${from}-01`,
      );
}

/** The form on the pay saved now. A joint line takes the whole typed pay of the two people on it. */
export function withHaveChild(
  page: PayPage,
  draft: HaveChildDraft,
  isJoint: (line: PickedLine) => boolean,
): HaveChildDraft {
  const onSaved = (parent: ChildParent): ChildPay => {
    const pay = draft[parent];
    const canWork = parent === "mine" ? canWorkOutLeavePay(page) : page.worksOutPay;
    const joint = pay.line !== null && isJoint(pay.line);
    const keepsTyped = !pay.worksOut && !joint && pay.amount !== null;
    const worksOut = canWork && !joint && !keepsTyped;
    const { type } = pay.leave;
    const offered = type === null || childLeaveTypes(page, parent).includes(type);
    return { ...pay, joint, worksOut, leave: offered ? pay.leave : NO_LEAVE };
  };
  const kept = draft.ukRules === page.worksOutPay ? draft : { ...draft, ...NO_BENEFIT };
  const next = {
    ...kept,
    ukRules: page.worksOutPay,
    mine: onSaved("mine"),
    second: onSaved("second"),
  };
  return {
    ...next,
    mine: { ...next.mine, plan: leavePlan(page, next, "mine") },
    second: { ...next.second, plan: leavePlan(page, next, "second") },
  };
}

/** One parent's fields with another line picked: pay typed for the line before goes with it. */
export const withChildPayLine = (
  draft: HaveChildDraft,
  parent: ChildParent,
  line: PickedLine | null,
): HaveChildDraft => ({
  ...draft,
  [parent]: { ...draft[parent], line, amount: null },
});

/** A stretch of months at one amount. */
export interface MonthRun {
  from: BudgetMonth;
  to: BudgetMonth;
  months: number;
  amount: number;
}

/** Joins the closest neighbours first, at their average, so the total stays the same. */
export function joinedMonths(
  months: ReadonlyArray<{ month: BudgetMonth; pay: number }>,
  most: number,
): Array<MonthRun> {
  const runs = months.map(({ month, pay }) => ({ from: month, to: month, months: 1, total: pay }));
  const gap = (i: number): number => {
    const [a, b] = [runs[i], runs[i + 1]];
    if (!a || !b) {
      return Number.POSITIVE_INFINITY;
    }
    const apart = a.total / a.months - b.total / b.months;
    return ((a.months * b.months) / (a.months + b.months)) * apart ** 2;
  };
  while (runs.length > 1) {
    const gaps = runs.slice(1).map((_, i) => gap(i));
    const smallest = Math.min(...gaps);
    if (runs.length <= most && smallest > 0) {
      break;
    }
    const at = gaps.indexOf(smallest);
    const [a, b] = [runs[at], runs[at + 1]];
    if (!a || !b) {
      break;
    }
    runs.splice(at, 2, {
      from: a.from,
      to: b.to,
      months: a.months + b.months,
      total: a.total + b.total,
    });
  }
  return runs.map(({ total, ...run }) => ({
    ...run,
    amount: Math.round((total / run.months) * 100) / 100,
  }));
}

const toPence = (amount: number): number => Math.round(amount * 100) / 100;

const leaveMonths = (draft: HaveChildDraft, parent: ChildParent) =>
  showsChildLeavePay(draft, parent) ? (draft[parent].plan?.months ?? []) : [];

/** The stretches a parent's worked-out pay is saved as. Months join only when both need it. */
export function childPayRuns(draft: HaveChildDraft, parent: ChildParent): Array<MonthRun> {
  const needs = (one: ChildParent) =>
    joinedMonths(leaveMonths(draft, one), Number.POSITIVE_INFINITY).length;
  const others = needs(parent === "mine" ? "second" : "mine");
  const most = Math.max(MAX_LEAVE_CHANGES / 2, MAX_LEAVE_CHANGES - others);
  return joinedMonths(leaveMonths(draft, parent), most);
}

/** Whether some months were joined at an average. */
export const joinsChildPayMonths = (draft: HaveChildDraft, parent: ChildParent): boolean => {
  const runs = childPayRuns(draft, parent);
  return leaveMonths(draft, parent).some(({ month, pay }) =>
    runs.some(({ from, to, amount }) => from <= month && month <= to && amount !== toPence(pay)),
  );
};

export interface ChildBenefitRun {
  from: BudgetMonth;
  /** Null for the last one, which carries on. */
  to: BudgetMonth | null;
  amount: number;
  taxYear: UkTaxYear;
  /** The weeks Child Benefit counts in that tax year. */
  weeks: number;
  /** True when that year's rates are not published, so the last published ones are used. */
  latestUsed: boolean;
  /** True when the rates are announced and not yet law. */
  announced: boolean;
}

const isWhole = (n: number | null, least: number): n is number =>
  n !== null && Number.isInteger(n) && n >= least;

const childrenFit = ({ children, counted }: HaveChildDraft): boolean =>
  isWhole(children, 1) && isWhole(counted, 0) && children + counted <= MAX_CHILD_BENEFIT_CHILDREN;

/** Child Benefit a month for the children this plan adds, with each April's rate its own amount. */
export function childBenefitRuns(draft: HaveChildDraft, last: BudgetMonth): Array<ChildBenefitRun> {
  const { benefit, children, counted, benefitFrom } = draft;
  if (!draft.ukRules || benefit !== "yes" || benefitFrom === null || !childrenFit(draft)) {
    return [];
  }
  const already = counted ?? 0;
  const runs: Array<ChildBenefitRun> = [];
  for (let month = benefitFrom; month <= last; month = addBudgetMonths(month, 1)) {
    const label = getUkTaxYearForDate(`${month}-28`);
    const isPublished = isSupportedUkTaxYear(label);
    const taxYear = isPublished ? label : getLatestSupportedUkTaxYear();
    const yearly = (n: number) =>
      n === 0 ? 0 : estimateChildBenefit({ children: n, higherIncome: null, taxYear }).annual;
    const amount =
      Math.round(((yearly(already + (children ?? 0)) - yearly(already)) / 12) * 100) / 100;
    const before = runs.at(-1);
    if (before?.amount !== amount) {
      if (before) {
        before.to = addBudgetMonths(month, -1);
      }
      runs.push({
        from: month,
        to: null,
        amount,
        taxYear,
        weeks: childBenefitWeeksInTaxYear(taxYear),
        latestUsed: !isPublished,
        announced: isProvisionalUkTaxYear(taxYear),
      });
    } else if (!isPublished) {
      before.latestUsed = true;
    }
  }
  return runs;
}

const isPercent = (percent: number | null | undefined): boolean =>
  percent != null && percent >= 0 && percent <= 100;

function payProblems(
  draft: HaveChildDraft,
  parent: ChildParent,
  inPlan: (month: BudgetMonth | null) => boolean,
): Array<HaveChildField> {
  const pay = draft[parent];
  const { leave, line, from, to } = pay;
  const other = draft[parent === "mine" ? "second" : "mine"].line;
  const sameLine =
    parent === "second" &&
    draft.whose === "both" &&
    line !== null &&
    other !== null &&
    (line.ref.link ?? line.ref.entryId) === (other.ref.link ?? other.ref.entryId);
  const wrong: Array<[ChildPayPart, boolean]> = [["Line", line === null || sameLine]];
  if (pay.worksOut) {
    const { type, weeksOff, employerPay } = leave;
    const kind = type === null ? null : UK_LEAVE_TYPES[type].pay.kind;
    const [first, after] = employerPay;
    const extra = kind === "statutory" && leave.employerPaysMore;
    const half = (after?.weeks ?? null) !== null || (after?.percent ?? null) !== null;
    wrong.push(
      ["Salary", parent === "second" && !isPositive(pay.salary)],
      ["Type", type === null],
      ["From", !inPlan(from)],
      ["Weeks", !isWhole(weeksOff, 1) || weeksOff > maxChildWeeksOff(draft, parent)],
      ["Allowance", kind === "allowance" && !isZeroOrMore(leave.allowanceWeekly)],
      ["Weeks1", extra && !isWhole(first?.weeks ?? null, 1)],
      ["Percent1", extra && !isPercent(first?.percent)],
      ["Weeks2", extra && half && !isWhole(after?.weeks ?? null, 1)],
      ["Percent2", extra && half && !isPercent(after?.percent)],
    );
  } else {
    wrong.push(["From", !inPlan(from)]);
  }
  if (isChildPayTyped(pay)) {
    wrong.push(
      ["Amount", !isZeroOrMore(pay.amount)],
      ["To", to !== null && (!inPlan(to) || (from !== null && to < from))],
    );
  }
  return wrong.flatMap(([part, isWrong]) => (isWrong ? [`${parent}${part}` as const] : []));
}

/** The fields still missing or wrong, in the form's order: empty when it can be used. */
export function haveChildProblems(
  draft: HaveChildDraft,
  inPlan: (month: BudgetMonth | null) => boolean,
): Array<HaveChildField> {
  const { childcare, childcareFrom, childcareTo, costs, costsMonth, support, benefit } = draft;
  const counts = benefit === "yes";
  const { children, counted } = draft;
  const wrong: Array<[HaveChildField, boolean]> = draft.ukRules
    ? [
        ["benefit", benefit === null],
        ["children", counts && !isWhole(children, 1)],
        [
          "counted",
          counts && (!isWhole(counted, 0) || (isWhole(children, 1) && !childrenFit(draft))),
        ],
        ["benefitFrom", counts && !inPlan(draft.benefitFrom)],
      ]
    : [
        ["support", support !== null && !isZeroOrMore(support)],
        ["benefitFrom", isPositive(support) && !inPlan(draft.benefitFrom)],
      ];
  wrong.push(
    ["childcare", childcare !== null && !isZeroOrMore(childcare)],
    ["childcareFrom", isPositive(childcare) && !inPlan(childcareFrom)],
    [
      "childcareTo",
      isPositive(childcare) &&
        childcareTo !== null &&
        (!inPlan(childcareTo) || (childcareFrom !== null && childcareTo < childcareFrom)),
    ],
    ["childCosts", costs !== null && !isZeroOrMore(costs)],
    ["costsMonth", isPositive(costs) && !inPlan(costsMonth)],
  );
  const problems: Array<HaveChildField> = [
    ...(draft.whose === null ? (["whose"] as const) : []),
    ...CHILD_PARENTS.flatMap((parent) =>
      childPayChanges(draft, parent) ? payProblems(draft, parent, inPlan) : [],
    ),
    ...wrong.flatMap(([field, isWrong]) => (isWrong ? [field] : [])),
  ];
  const hasChange =
    draft.whose !== "neither" ||
    counts ||
    isPositive(support) ||
    isPositive(childcare) ||
    isPositive(costs);
  return problems.length === 0 && !hasChange ? ["childNothing"] : problems;
}

/** The changes a finished form stands for. They hold amounts and months, never the kind of leave. */
export function haveChildChanges(
  draft: HaveChildDraft,
  last: BudgetMonth,
  newId: () => string,
  words: HaveChildWords,
): Array<PlanChange> {
  const pay = CHILD_PARENTS.flatMap((parent): Array<PlanChange> => {
    const part = draft[parent];
    const { line, from, amount } = part;
    if (!childPayChanges(draft, parent) || line === null || from === null) {
      return [];
    }
    const runs = isChildPayTyped(part)
      ? amount === null
        ? []
        : [{ from, to: part.to, amount }]
      : childPayRuns(draft, parent);
    return runs.map((run) => ({
      id: newId(),
      kind: "amount",
      line: line.ref,
      lineName: line.name,
      to: { amount: run.amount, frequency: "monthly" },
      fromMonth: run.from,
      toMonth: run.to,
    }));
  });
  const income = { category: BUDGET_INCOME_CATEGORY, isIncome: true, isEssential: true };
  const { support, benefitFrom, childcare, childcareFrom, costs, costsMonth } = draft;
  const benefit = childBenefitRuns(draft, last).map(({ from, to, amount }) =>
    spendingLine({
      ...income,
      id: newId(),
      name: words.childBenefit,
      amount,
      startMonth: from,
      endMonth: to,
    }),
  );
  return [
    ...pay,
    ...benefit,
    ...(!draft.ukRules && isPositive(support) && benefitFrom !== null
      ? [
          spendingLine({
            ...income,
            id: newId(),
            name: words.childSupport,
            amount: support,
            startMonth: benefitFrom,
            endMonth: null,
          }),
        ]
      : []),
    ...(isPositive(childcare) && childcareFrom !== null
      ? [
          spendingLine({
            id: newId(),
            name: words.childcare,
            category: BUDGET_CHILDREN_CATEGORY,
            isEssential: true,
            amount: childcare,
            startMonth: childcareFrom,
            endMonth: draft.childcareTo,
          }),
        ]
      : []),
    ...(isPositive(costs) && costsMonth !== null
      ? [
          spendingLine({
            id: newId(),
            name: words.childCosts,
            category: BUDGET_CHILDREN_CATEGORY,
            amount: costs,
            startMonth: costsMonth,
            endMonth: costsMonth,
          }),
        ]
      : []),
  ];
}
