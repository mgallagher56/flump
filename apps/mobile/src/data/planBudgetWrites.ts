import { BackendError } from "@flump/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { useApi } from "./ApiProvider";
import { createBudgetEntry, isConflict, setBudgetRows, updateBudgetEntry } from "./budget";
import type { AppBudgetEntry, BudgetEntryUpdate, NewBudgetEntry } from "./budget";
import { isLocalRow } from "./outbox";
import { useOutboxContext } from "./OutboxProvider";
import { queryKeys } from "./queryKeys";

export type PlanBudgetResult = "saved" | "offline" | "conflict" | "leftPlan" | "failed";

export interface PlanBudgetWrites {
  add: (entry: NewBudgetEntry, idempotencyKey: string) => Promise<PlanBudgetResult>;
  update: (id: string, change: BudgetEntryUpdate) => Promise<PlanBudgetResult>;
}

export function usePlanBudgetWrites(): PlanBudgetWrites {
  const api = useApi();
  const queryClient = useQueryClient();
  const outbox = useOutboxContext();
  return useMemo(() => {
    const key = queryKeys.budgetEntries();
    const readAgain = () => queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
    const save = async (
      fromPlan: NewBudgetEntry["fromPlan"],
      send: () => Promise<AppBudgetEntry>,
      place: (rows: Array<AppBudgetEntry>, saved: AppBudgetEntry) => Array<AppBudgetEntry>,
    ): Promise<PlanBudgetResult> => {
      if (outbox?.offline) {
        return "offline";
      }
      try {
        const saved = await send();
        await setBudgetRows(queryClient, (rows) => place(rows, saved));
        return "saved";
      } catch (error) {
        if (isConflict(error)) {
          await readAgain();
          return "conflict";
        }
        void readAgain();
        const left = error instanceof BackendError && error.status === 409 && fromPlan;
        return left ? "leftPlan" : "failed";
      } finally {
        if (fromPlan) {
          void queryClient
            .invalidateQueries({ queryKey: queryKeys.savedPlans() })
            .catch(() => undefined);
        }
      }
    };
    return {
      add: (entry, idempotencyKey) =>
        save(
          entry.fromPlan,
          () => createBudgetEntry(api, entry, idempotencyKey),
          (rows, saved) => [...rows.filter(({ id }) => id !== saved.id), saved],
        ),
      update: async (id, change) => {
        if (isLocalRow(id) || outbox?.outbox.waitsFor(id)) {
          void outbox?.outbox.flush();
          return outbox?.offline ? "offline" : "failed";
        }
        const rows = queryClient.getQueryData<Array<AppBudgetEntry>>(key);
        const version = rows?.find((row) => row.id === id)?.updatedAt;
        return save(
          change.fromPlan,
          () => updateBudgetEntry(api, id, change, version),
          (now, saved) => now.map((row) => (row.id === id ? saved : row)),
        );
      },
    };
  }, [api, outbox, queryClient]);
}
