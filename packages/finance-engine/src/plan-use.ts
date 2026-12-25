import type { BudgetAmountChange, BudgetLineDates, BudgetMonth } from "./budget-dates.js";
import type { PlanChange, PlanFrequency } from "./plan-change.js";
import { changedPlanLine } from "./plan-changes.js";

/** A saved budget line, as the API sends it. */
export interface SavedBudgetLine extends BudgetLineDates {
  id: string;
  name: string;
  category: string;
  amount: number;
  frequency: string;
  dueMonths?: ReadonlyArray<number> | null;
  isIncome: boolean;
  isEssential: boolean;
  oneOff?: boolean;
  linkKind?: string | null;
}

export type PlanUse =
  /** A new line, to add. `oneOff` where the budget can hold a cost paid once. */
  | {
      kind: "add";
      line: {
        name: string;
        category: string;
        amount: number;
        frequency: PlanFrequency;
        isIncome: boolean;
        isEssential: boolean;
        startMonth: BudgetMonth;
        endMonth: BudgetMonth | null;
        oneOff: boolean;
      };
    }
  /** New values for a saved line, to edit. */
  | {
      kind: "edit";
      entryId: string;
      values: {
        amount: number;
        endMonth: BudgetMonth | null;
        amountChanges: Array<BudgetAmountChange>;
      };
    }
  /** The change takes the line out of every month: it is deleted on Budget, not edited. */
  | { kind: "remove"; entryId: string }
  /** A line paid in set months would count every month: the budget needs a second line for that. */
  | { kind: "newTiming"; entryId: string }
  /** The line reads a figure kept elsewhere, so it is changed there. */
  | { kind: "elsewhere"; link: "take_home" | "housing" | "savings" | "debt" }
  /** The line is no longer in the budget. */
  | { kind: "gone" };

/** Whether the plan holds a change to the same line before this one, to be used first. */
export function hasEarlierLineChange(
  change: PlanChange,
  changes: ReadonlyArray<PlanChange>,
): boolean {
  const entryId = change.kind === "add" ? undefined : change.line.entryId;
  const place = changes.findIndex(({ id }) => id === change.id);
  return (
    entryId !== undefined &&
    changes
      .slice(0, Math.max(0, place))
      .some((other) => other.kind !== "add" && other.line.entryId === entryId)
  );
}

const pence = (n: number): number => Math.round(n * 100) / 100;

const LINKS = ["take_home", "housing", "savings", "debt"] as const;

/** `oneOffs`: whether the person's budget can hold a cost paid once (the `yearlyBills` area). */
export function planChangeUse(
  change: PlanChange,
  saved: ReadonlyArray<SavedBudgetLine>,
  oneOffs: boolean,
): PlanUse {
  if (change.kind === "add") {
    const { id: _id, kind: _kind, ...line } = change;
    const once = line.frequency === "monthly" && line.endMonth === line.startMonth;
    return {
      kind: "add",
      line:
        once && oneOffs
          ? { ...line, frequency: "annual", oneOff: true }
          : { ...line, oneOff: false },
    };
  }
  if (change.line.link !== undefined) {
    return { kind: "elsewhere", link: change.line.link };
  }
  const { entryId } = change.line;
  const entry = saved.find(({ id }) => id === entryId);
  if (!entry) {
    return { kind: "gone" };
  }
  const link = LINKS.find((kind) => kind === entry.linkKind);
  if (link) {
    return { kind: "elsewhere", link };
  }
  const line = changedPlanLine(entry, change);
  if (line?.amountChanges?.some(({ everyMonth }) => everyMonth)) {
    return { kind: "newTiming", entryId };
  }
  return line
    ? {
        kind: "edit",
        entryId,
        values: {
          amount: pence(line.amount),
          endMonth: line.endMonth ?? null,
          amountChanges: (line.amountChanges ?? []).map(({ month, amount }) => ({
            month,
            amount: pence(amount),
          })),
        },
      }
    : { kind: "remove", entryId };
}
