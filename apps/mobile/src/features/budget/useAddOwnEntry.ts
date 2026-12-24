/**
 * Adding an entry of the person's own, as web's `addOwnEntry`: where it would take the place of the
 * take-home or housing line Flump adds from a saved figure, that line is saved first, so it stays
 * in the budget (`linkedLineToKeep`).
 */
import type { CreateBudgetEntryRequest } from "@flump/api-contract";
import { linkedLineToKeep } from "@flump/finance-engine/budget";
import { useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useRef } from "react";
import { useBudgetWrites } from "../../data/budget";
import type { AppBudgetEntry, BudgetWriteResult } from "../../data/budget";
import { queryKeys } from "../../data/queryKeys";
import type { BudgetPageState } from "./useBudgetData";

export function useKeepLinkedLine<Result extends string>(
  page: BudgetPageState,
  add: (entry: CreateBudgetEntryRequest, key: string) => Promise<Result>,
): (entry: Parameters<typeof linkedLineToKeep>[0]) => Promise<Result | null> {
  const queryClient = useQueryClient();
  // One key per line kept, so a try again after a lost answer never saves it twice.
  const keptKeys = useRef(new Map<string, string>());
  return async (entry) => {
    const kept = linkedLineToKeep(
      entry,
      // As of the last write: adds made one after another see each other before the page redraws.
      queryClient.getQueryData<ReadonlyArray<AppBudgetEntry>>(queryKeys.budgetEntries()) ?? [],
      {
        takeHome: page.takeHome,
        housingPayment: page.housingPayment,
        everyMonth: page.budgetRowsEveryMonth,
      },
      page.month,
    );
    if (kept) {
      const line = JSON.stringify(kept);
      const keptKey = keptKeys.current.get(line) ?? Crypto.randomUUID();
      keptKeys.current.set(line, keptKey);
      const result = await add(kept, keptKey);
      if (result !== "saved" && result !== "kept") {
        return result;
      }
      keptKeys.current.delete(line);
    }
    return null;
  };
}

export function useKeepingLinkedLine<Result extends string>(
  page: BudgetPageState,
  add: (entry: CreateBudgetEntryRequest, key: string) => Promise<Result>,
): (entry: CreateBudgetEntryRequest, key: string) => Promise<Result> {
  const keepLinkedLine = useKeepLinkedLine(page, add);
  return async (entry, key) =>
    (await keepLinkedLine({ ...entry, isIncome: entry.isIncome === true })) ?? add(entry, key);
}

export function useAddOwnEntry(
  page: BudgetPageState,
): (entry: CreateBudgetEntryRequest, key: string) => Promise<BudgetWriteResult> {
  return useKeepingLinkedLine(page, useBudgetWrites().add);
}
