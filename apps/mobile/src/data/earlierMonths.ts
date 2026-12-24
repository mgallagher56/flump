import { BackendError, savedNothing } from "@flump/api-client";
import { saveFailedMessage } from "@flump/copy/accountForms";
import { CONFLICT_MESSAGE } from "@flump/copy/conflict";
import { BALANCES_NOT_SAVED, MONTH_REFUSED } from "@flump/copy/earlierMonths";
import type { CheckInRow, SnapshotPayload } from "@flump/finance-engine/check-in";
import { useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { invalidateBalances, putSnapshot } from "./checkIn";
import type { AccountDetails } from "./checkIn";
import {
  changedUnseen,
  checkInEdit,
  checkInTarget,
  landSnapshot,
  monthAsRead,
} from "./checkInEdit";
import { cannotReach } from "./outbox";
import { useOutboxContext } from "./OutboxProvider";
import { queryKeys } from "./queryKeys";

export interface EarlierMonthSave {
  month: string;
  payload: SnapshotPayload;
  rows: ReadonlyArray<CheckInRow>;
  details: AccountDetails;
}

export type EarlierMonthResult =
  | { status: "saved" | "kept" }
  | { status: "failed"; message: string; changed: boolean };

const NOT_SAVED = `${BALANCES_NOT_SAVED.title}. ${BALANCES_NOT_SAVED.description}`;

const REFUSED = `${MONTH_REFUSED.title}. ${MONTH_REFUSED.description}`;

const CHANGED_ELSEWHERE = new Set([404, 409, 412]);

async function failure(queryClient: QueryClient, error: unknown): Promise<EarlierMonthResult> {
  const { status = 0, kind = "unknown" } = error instanceof BackendError ? error : {};
  const changed = CHANGED_ELSEWHERE.has(status);
  const nothing = savedNothing(error) || changed;
  const reading = invalidateBalances(queryClient).catch(() => undefined);
  if (changed) {
    await reading;
  }
  const message =
    status === 412
      ? CONFLICT_MESSAGE
      : status === 409
        ? REFUSED
        : nothing
          ? NOT_SAVED
          : saveFailedMessage(kind);
  return { status: "failed", message, changed };
}

export function useSaveEarlierMonth(): (save: EarlierMonthSave) => Promise<EarlierMonthResult> {
  const api = useApi();
  const queryClient = useQueryClient();
  const outbox = useOutboxContext();

  return async ({ month, payload, rows, details }) => {
    const edit = checkInEdit(queryClient, month, payload, rows, details);
    const saving = new Set(payload.values.map((value) => value.accountId));
    const cached = queryClient.getQueryData<AccountDetails>(queryKeys.accountDetails()) ?? details;
    const read = monthAsRead(cached, month, saving);
    if (changedUnseen(edit, read.figures, (id) => edit.base?.[id])) {
      return { status: "failed", message: CONFLICT_MESSAGE, changed: true };
    }
    const keep = async (): Promise<EarlierMonthResult> => {
      try {
        await outbox?.outbox.update(edit);
        return { status: "kept" };
      } catch {
        return { status: "failed", message: NOT_SAVED, changed: false };
      }
    };
    if (outbox?.offline) {
      return keep();
    }
    if (outbox && (read.unversioned || outbox.outbox.waitsFor(checkInTarget(month)))) {
      const kept = await keep();
      await outbox.outbox.flush();
      return kept.status === "kept" && !outbox.outbox.waitsFor(edit.target)
        ? { status: "saved" }
        : kept;
    }
    try {
      landSnapshot(queryClient, await putSnapshot(api, month, payload, read.condition));
    } catch (error) {
      if (outbox && cannotReach(error)) {
        return keep();
      }
      return failure(queryClient, error);
    }
    void invalidateBalances(queryClient).catch(() => undefined);
    return { status: "saved" };
  };
}
