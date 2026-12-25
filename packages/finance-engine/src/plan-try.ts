import type { BudgetEntryItem } from "./ai-context-pack.js";
import type { BudgetMonth } from "./budget-dates.js";
import { BUDGET_INCOME_CATEGORY } from "./budget-entry-names.js";
import { isIsaAccount, isPensionAccount } from "./joint-share.js";
import { budgetRowLanding, SAVINGS_CATEGORY } from "./picture/selectors/budget-totals.js";
import type { PlanChange, PlanFrequency } from "./plan-change.js";
import { planLineFor } from "./plan-changes.js";
import type { PlanPeriod } from "./plan-comparison.js";
import { isPositive, isZeroOrMore, spendingLine } from "./plan-draft-parts.js";
import type { DraftMonths, PickedLine } from "./plan-draft-parts.js";
import type { RawAccount } from "./portfolio.js";

/** "Things you could try", in the one order everyone sees. The advice policy fixes the list. */
export const PLAN_TRIES = ["newAmount", "pause", "setAside", "moveOneOff", "extraMoney"] as const;
export type PlanTry = (typeof PLAN_TRIES)[number];

export interface TryDraft extends DraftMonths {
  starter: "tryOne";
  option: PlanTry;
  line: PickedLine | null;
  amount: number | null;
  frequency: PlanFrequency;
  /** The one-off cost being moved, at the person's share. Null until one is picked. */
  oneOff: { amount: number; category: string } | null;
}

export type TryField = "line" | "amount" | "from" | "to";

export interface TryWords {
  extraMoney: string;
}

/** The form of one option, with nothing picked or typed. */
export const emptyTryDraft = (option: PlanTry): TryDraft => ({
  starter: "tryOne",
  option,
  line: null,
  amount: null,
  frequency: "monthly",
  oneOff: null,
  from: null,
  to: null,
});

const LEFT_OUT_NAME =
  /\b(?:debts?|loans?|(?:credit|store)[ -]cards?|overdrafts?|(?:re)?financ(?:es?|ed|ing)|hire[ -]purchases?|BNPL|buy[ -]now,?[ -]pay[ -]later|repayments?|arrears|(?:re)?mortgag(?:es?|ed|ing)|borrow(?:s|ed|ings?)?|pensions?|SIPPs?|invest(?:s|ed|ing|ments?|ors?)?|stocks|shares|insurances?|assurances?)\b/i;
const ISA_NAME = /\bL?ISAs?\b|\b(?:[Ll]?isas?|Isas?|LIsas?)\b(?!['’]s)/;
const isLeftOutName = (name: string): boolean => LEFT_OUT_NAME.test(name) || ISA_NAME.test(name);

const isLeftOutAccount = (account: RawAccount): boolean =>
  account.type === "Investment" ||
  isPensionAccount(account) ||
  isIsaAccount(account) ||
  isLeftOutName(account.name ?? "");

/** Whether an option may offer a budget line, by the advice policy's rules. */
export function fitsTry(
  line: BudgetEntryItem,
  option: PlanTry,
  accounts: ReadonlyArray<RawAccount>,
): boolean {
  if (line.isIncome || [line.name, line.category].some(isLeftOutName)) {
    return false;
  }
  if (option === "setAside") {
    const account = accounts.find(({ id }) => id === line.linkAccountId);
    return (
      line.category === SAVINGS_CATEGORY && !line.oneOff && !(account && isLeftOutAccount(account))
    );
  }
  return (
    option !== "extraMoney" &&
    line.category !== SAVINGS_CATEGORY &&
    !line.isEssential &&
    !line.linked &&
    (line.oneOff === true) === (option === "moveOneOff")
  );
}

/** The fields still missing or wrong, in the form's order. */
export function tryProblems(
  draft: TryDraft,
  inPlan: (month: BudgetMonth | null) => boolean,
): Array<TryField> {
  const { option, line, amount, from, to } = draft;
  const problems: Array<TryField> = [];
  if (option !== "extraMoney" && (line === null || (option === "moveOneOff" && !draft.oneOff))) {
    problems.push("line");
  }
  if (
    option === "extraMoney" ? !isPositive(amount) : asksTryAmount(option) && !isZeroOrMore(amount)
  ) {
    problems.push("amount");
  }
  if (!inPlan(from)) {
    problems.push("from");
  }
  const noEnd = to === null && !needsTryEnd(option);
  if (option !== "moveOneOff" && !noEnd && !(inPlan(to) && (from === null || (to ?? "") >= from))) {
    problems.push("to");
  }
  return problems;
}

/** Whether an option asks for an amount: a pause and a moved cost do not. */
export const asksTryAmount = (option: PlanTry): boolean =>
  option !== "pause" && option !== "moveOneOff";

/** Whether an option runs between two months, so its last month must be picked. */
export const needsTryEnd = (option: PlanTry): boolean =>
  option === "pause" || option === "extraMoney";

/** The changes a finished form stands for. Call only once `tryProblems` finds nothing. */
export function tryChanges(
  { option, line, amount, frequency, oneOff, from, to }: TryDraft,
  thisMonth: BudgetMonth,
  newId: () => string,
  words: TryWords,
): Array<PlanChange> | null {
  if (from === null) {
    return null;
  }
  if (option === "extraMoney") {
    return amount === null
      ? null
      : [
          spendingLine({
            id: newId(),
            name: words.extraMoney,
            category: BUDGET_INCOME_CATEGORY,
            isIncome: true,
            isEssential: true,
            amount,
            startMonth: from,
            endMonth: to,
          }),
        ];
  }
  if (line === null) {
    return null;
  }
  const about = { id: newId(), line: line.ref, lineName: line.name };
  if (option === "pause") {
    return [{ ...about, kind: "stop", fromMonth: from, toMonth: to }];
  }
  if (option === "moveOneOff") {
    return oneOff === null
      ? null
      : [
          { ...about, kind: "stop", fromMonth: thisMonth, toMonth: null },
          spendingLine({
            id: newId(),
            name: line.name,
            ...oneOff,
            startMonth: from,
            endMonth: from,
          }),
        ];
  }
  return amount === null
    ? null
    : [{ ...about, kind: "amount", to: { amount, frequency }, fromMonth: from, toMonth: to }];
}

/** An open form on the budget saved now: the cost being moved can change while it is open. */
export function tryDraftOnSaved(draft: TryDraft, lines: ReadonlyArray<BudgetEntryItem>): TryDraft {
  const row = draft.line && planLineFor(lines, draft.line.ref);
  const due = row?.oneOff ? row.endMonth : null;
  return {
    ...draft,
    oneOff:
      row && due && draft.option === "moveOneOff"
        ? { amount: Math.round(budgetRowLanding(row, due) * 100) / 100, category: row.category }
        : null,
  };
}

/** One figure on both sides, or what stops it being known. */
export type TryFigure =
  | { status: "known"; yours: number; withPlan: number }
  | { status: "noIncome" | "notSet" };

export interface TryResult {
  /** The last of the 12 months. */
  to: BudgetMonth;
  /** Only for an option that changes it: the two are never added together. */
  setAside: TryFigure | null;
  leftOver: TryFigure;
}

/** What the option does to the next 12 months, from the same figures as the plan's own result. */
export function tryResult(option: PlanTry, { to, sides }: PlanPeriod): TryResult {
  if (sides === null) {
    const notSet = { status: "notSet" } as const;
    return { to, setAside: null, leftOver: notSet };
  }
  const { yours, withPlan } = sides;
  return {
    to,
    setAside:
      option === "setAside"
        ? { status: "known", yours: yours.setAside, withPlan: withPlan.setAside }
        : null,
    leftOver:
      yours.leftOver === null || withPlan.leftOver === null
        ? { status: "noIncome" }
        : { status: "known", yours: yours.leftOver, withPlan: withPlan.leftOver },
  };
}
