import { selectPayPage } from "./pay-page.js";
import type { PayPage } from "./pay-page.js";
import { isFigureKnown } from "./picture/figure.js";
import { profileFactsFromProfile } from "./picture/input.js";
import type { StoredProfile } from "./picture/input.js";
import { selectTakeHome } from "./picture/selectors/take-home.js";
import type { TakeHome } from "./picture/selectors/take-home.js";
import { isPositive, isZeroOrMore } from "./plan-draft-parts.js";
import type { DraftMonths, PickedLine } from "./plan-draft-parts.js";
import { getUkTaxYearContext } from "./uk-tax-year-calendar.js";

/** The hours in a week. */
export const MAX_WEEKLY_HOURS = 168;

export interface NewPayDraft extends DraftMonths {
  starter: "newPay";
  line: PickedLine | null;
  /** True when the line is shared, so one person's pay is only part of it. */
  joint: boolean;
  /** False when Flump cannot work the pay out, so the take-home is typed into `amount`. */
  worksOut: boolean;
  /** Null until the person picks: neither way is chosen for them. */
  by: "hours" | "salary" | null;
  hoursNow: number | null;
  hoursNew: number | null;
  /** The new pay before tax, a year. */
  salary: number | null;
  /** The new take-home a month: worked out from the fields above, or typed. */
  amount: number | null;
}

export type NewPayField = "line" | "newPayBy" | "hoursNow" | "hoursNew" | "salary" | "amount";

type WorkedOut = Extract<TakeHome, { basis: "worked-out" }>;

export interface NewPayEstimate {
  /** The new pay before tax, a year. */
  salary: number;
  now: WorkedOut;
  next: WorkedOut;
  /** What the sums took as read or left out, in the engine's own words. */
  notes: ReadonlyArray<string>;
}

const isWeek = (hours: number | null): hours is number =>
  isPositive(hours) && hours <= MAX_WEEKLY_HOURS;

/** The person's saved pay as the Income page reads it, for the tax year of `today`. */
export const planPay = (profile: StoredProfile | null | undefined, today: Date): PayPage =>
  selectPayPage({
    profile,
    annualSalary: profileFactsFromProfile(profile).annualSalary,
    taxYear: getUkTaxYearContext(today).ratesYear,
  });

/** Whether new pay can be worked out from this person's saved pay. */
export const canWorkOutNewPay = (page: PayPage): boolean => page.state.kind === "workedOut";

/** Pay before tax on the new hours or salary, or null until the fields it needs are typed. */
export function newPayBeforeTax(
  draft: Pick<NewPayDraft, "by" | "hoursNow" | "hoursNew" | "salary">,
  savedSalary: number,
): number | null {
  if (draft.by === "salary") {
    return isPositive(draft.salary) ? draft.salary : null;
  }
  const { hoursNow, hoursNew } = draft;
  return draft.by === "hours" && isWeek(hoursNow) && isWeek(hoursNew)
    ? Math.round(((savedSalary * hoursNew) / hoursNow) * 100) / 100
    : null;
}

/** Take-home pay now and on the new pay, by the Income page's own sums. */
export function newPayEstimate(page: PayPage, draft: NewPayDraft): NewPayEstimate | null {
  const salary = newPayBeforeTax(draft, page.savedSalary);
  if (page.state.kind !== "workedOut" || salary === null || draft.joint) {
    return null;
  }
  const next = selectTakeHome(page.facts, {
    taxYear: page.taxYear,
    overrides: { annualSalary: salary },
  });
  return isFigureKnown(next) && next.value.basis === "worked-out"
    ? { salary, now: page.state.takeHome, next: next.value, notes: next.assumptions ?? [] }
    : null;
}

/** The form on this saved pay: worked out where it can be, but never over an amount typed. */
export function withNewPay(page: PayPage, draft: NewPayDraft): NewPayDraft {
  const isTyped = !draft.worksOut && draft.amount !== null;
  const worksOut = canWorkOutNewPay(page) && !draft.joint && !isTyped;
  if (worksOut) {
    return { ...draft, worksOut, amount: newPayEstimate(page, draft)?.next.monthly ?? null };
  }
  return draft.worksOut
    ? { ...draft, worksOut, by: null, hoursNow: null, hoursNew: null, salary: null, amount: null }
    : draft;
}

/** The form with another line picked. An amount typed for the whole of a joint line goes with it. */
export const withPayLine = (
  page: PayPage,
  draft: NewPayDraft,
  line: PickedLine | null,
  joint: boolean,
): NewPayDraft =>
  withNewPay(page, { ...draft, line, joint, amount: joint === draft.joint ? draft.amount : null });

export function newPayProblems(draft: NewPayDraft): Array<NewPayField> {
  const wrong: Array<[NewPayField, boolean]> = [["line", draft.line === null]];
  if (!draft.worksOut) {
    wrong.push(["amount", !isZeroOrMore(draft.amount)]);
  } else if (draft.by === null) {
    wrong.push(["newPayBy", true]);
  } else if (draft.by === "hours") {
    wrong.push(["hoursNow", !isWeek(draft.hoursNow)], ["hoursNew", !isWeek(draft.hoursNew)]);
  } else {
    wrong.push(["salary", !isPositive(draft.salary)]);
  }
  const problems = wrong.flatMap(([field, isWrong]) => (isWrong ? [field] : []));
  return problems.length === 0 && draft.amount === null ? ["amount"] : problems;
}
