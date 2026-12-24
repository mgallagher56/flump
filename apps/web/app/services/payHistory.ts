import { PayHistoryListResponse } from "@flump/api-contract";
import type {
  CreatePayHistoryRequest,
  PayHistoryEntryDto,
  UpdatePayHistoryRequest,
} from "@flump/api-contract";
import { PAY_HISTORY_FORM } from "@flump/copy/payHistory";
import { apiFetch } from "./api-client";
import { BackendError } from "./backend-error";
import { isConflict, versionEtag } from "./conflict";

type Entries = Array<PayHistoryEntryDto>;
/** The row as last read: its version stops a change made elsewhere being written over. */
export type PayHistoryVersion = Pick<PayHistoryEntryDto, "id" | "updatedAt">;

const REFUSED: ReadonlySet<number> = new Set([404, 409]);

/** Refused because the history had moved on, so what is on screen is out of date. */
export class PayHistoryMovedOnError extends Error {}

function failure(error: unknown, words: string): Error {
  const movedOn =
    isConflict(error) || (error instanceof BackendError && REFUSED.has(error.status ?? 0));
  return movedOn
    ? new PayHistoryMovedOnError(PAY_HISTORY_FORM.changedElsewhere, { cause: error })
    : new Error(words, { cause: error });
}

/** The history as it stands, oldest first. */
export async function readPayHistory(signal?: AbortSignal): Promise<Entries> {
  return (await apiFetch("/user-profile/pay-history", { schema: PayHistoryListResponse, signal }))
    .entries;
}

/** Each write answers with the whole history, or throws what to tell the person. */
export async function addPay(body: CreatePayHistoryRequest): Promise<Entries> {
  try {
    const list = await apiFetch("/user-profile/pay-history", {
      method: "POST",
      schema: PayHistoryListResponse,
      body,
    });
    return list.entries;
  } catch (error) {
    throw failure(error, PAY_HISTORY_FORM.saveFailed);
  }
}

export async function changePay(
  { id, updatedAt }: PayHistoryVersion,
  body: UpdatePayHistoryRequest,
): Promise<Entries> {
  try {
    const list = await apiFetch(`/user-profile/pay-history/${encodeURIComponent(id)}`, {
      method: "PATCH",
      schema: PayHistoryListResponse,
      ifMatch: versionEtag(updatedAt),
      body,
    });
    return list.entries;
  } catch (error) {
    throw failure(error, PAY_HISTORY_FORM.saveFailed);
  }
}

export async function removePay(id: string): Promise<void> {
  try {
    await apiFetch(`/user-profile/pay-history/${encodeURIComponent(id)}`, {
      method: "DELETE",
      schema: PayHistoryListResponse,
    });
  } catch (error) {
    // Gone already (removed on another device) is the outcome asked for.
    if (!(error instanceof BackendError && error.status === 404)) {
      throw failure(error, PAY_HISTORY_FORM.removeFailed);
    }
  }
}
