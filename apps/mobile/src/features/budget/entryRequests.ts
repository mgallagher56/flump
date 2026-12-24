import type { CreateBudgetEntryRequest, UpdateBudgetEntryRequest } from "@flump/api-contract";
import type {
  EntryValues,
  ValidEntryValues,
} from "../../components/BudgetEntryForm/BudgetEntryForm";
import { savedOwnership } from "../../components/EntryOwnershipField/EntryOwnershipField";
import type { EntryOwnership } from "../../components/EntryOwnershipField/EntryOwnershipField";
import type { AppBudgetEntry } from "../../data/budget";
import { amountProblem, amountProblemMessage } from "../accounts/accountFormModel";
import { addedBill, addedDates, changedBill, changedDates, savedDates } from "./entryDates";

export const SOLE: EntryOwnership = { ownership: "sole", sharePercent: null };

export const ownershipAsked = (saved: EntryOwnership, partnerMode: boolean) =>
  partnerMode || saved.ownership === "joint" ? saved : undefined;

export function budgetAmountProblem(value: number | null, text: string): string | null {
  const problem = amountProblem(value, text);
  return problem ? amountProblemMessage(problem, false) : null;
}

export function newEntryRequest(values: ValidEntryValues): CreateBudgetEntryRequest {
  const isIncome = values.category === "income";
  return {
    category: values.category,
    name: values.name,
    amount: values.amount,
    frequency: values.frequency,
    isIncome,
    isEssential: isIncome ? true : values.isEssential,
    ...(values.ownership ?? { ownership: "sole" as const }),
    ...addedDates(values.dates),
    ...addedBill(values),
  };
}

export function changedEntryRequest(
  row: AppBudgetEntry,
  values: ValidEntryValues,
  unlinked?: Partial<EntryValues>,
): UpdateBudgetEntryRequest {
  const wasIncome = row.isIncome === true;
  const stillIncome = values.category === "income" || (row.category !== "income" && wasIncome);
  const was = savedOwnership(row);
  const ownership = values.ownership ?? unlinked?.ownership;
  return {
    name: values.name,
    ...((unlinked || values.amount !== row.amount) && { amount: values.amount }),
    ...(unlinked && { linkKind: null, linkAccountId: null }),
    frequency: values.frequency,
    category: values.category,
    isEssential: stillIncome ? true : values.isEssential,
    ...(stillIncome !== wasIncome && { isIncome: stillIncome }),
    ...(ownership &&
      (unlinked ||
        ownership.ownership !== was.ownership ||
        ownership.sharePercent !== was.sharePercent) &&
      ownership),
    ...(row.oneOff && !values.oneOff ? values.dates : changedDates(values.dates, savedDates(row))),
    ...changedBill(values, row),
  };
}
