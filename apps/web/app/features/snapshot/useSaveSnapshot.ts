import { parseEtag, UpsertSnapshotResponse } from "@flump/api-contract";
import { BALANCES_NOT_SAVED, MONTH_REFUSED } from "@flump/copy/earlierMonths";
import { useOptionalToast } from "@repo/ui";
import { useMemo, useRef } from "react";
import { useRevalidator } from "react-router";
import { apiFetchVersioned } from "~/services/api-client";
import { BackendError } from "~/services/backend-error";
import { CONFLICT_TOAST, isConflict, versionEtag } from "~/services/conflict";
import { hasSource, withoutSource } from "./checkInModel";
import type { MonthKey, SnapshotPayload } from "./snapshotModel";

export interface SaveSnapshotArgs {
  month: MonthKey;
  payload: SnapshotPayload;
  saved: number;
  skipped: number;
  /**
   * Save as you go (the account-by-account check-in): no error toast and no reload of saved data.
   * The caller shows its own inline state and calls `refresh` once at the end.
   */
  quiet?: boolean;
}

export type SaveSnapshot = ((args: SaveSnapshotArgs) => Promise<boolean>) & {
  /** Reloads the route's saved data once, after a run of quiet saves. */
  refresh?: () => void;
};

/** A saved month row as the loader returns it (`GET /account-details`), with its version. */
export interface SavedSnapshotRow {
  accountId?: string | null;
  year?: number | string | null;
  month?: number | string | null;
  updatedAt?: string | null;
}

const rowKey = (month: MonthKey, accountId: string) => `${month}|${accountId.toLowerCase()}`;

/** The condition a save carries, as `callBackend` options. */
interface SnapshotCondition {
  ifMatch?: string;
  ifNoneMatch?: "*";
}

/**
 * The condition for one save (BE-16). `If-Match` lists the version of every row for `month` this
 * tab has read (loader data) or written (the ETag of its own earlier saves) for the accounts in
 * `payload`. With no such row read, `If-None-Match: *`: a figure saved somewhere else meanwhile is
 * refused, never overwritten unseen. Neither when `saved` is missing (it was not read) or holds a
 * row whose version is unknown.
 */
export function snapshotCondition(
  month: MonthKey,
  payload: SnapshotPayload,
  saved: ReadonlyArray<SavedSnapshotRow> | undefined,
  written: ReadonlyMap<string, string>,
): SnapshotCondition {
  const keys = new Set(payload.values.map((v) => rowKey(month, v.accountId)));
  // One version per row, so the list never outgrows the batch: the one this tab wrote since the
  // loader last ran, else the one the loader read.
  const versions = new Map<string, string>();
  let unversioned = saved === undefined;
  for (const row of saved ?? []) {
    if (!row.accountId) {
      continue;
    }
    const key = rowKey(`${row.year}-${String(row.month).padStart(2, "0")}`, row.accountId);
    if (!keys.has(key)) {
      continue;
    }
    const etag = versionEtag(row.updatedAt);
    if (etag) {
      versions.set(key, etag);
    } else {
      unversioned = true;
    }
  }
  for (const key of keys) {
    const etag = written.get(key);
    if (etag) {
      versions.set(key, etag);
    }
  }
  const etags = new Set(versions.values());
  if (etags.size > 0) {
    return { ifMatch: [...etags].join(", ") };
  }
  return unversioned ? {} : { ifNoneMatch: "*" };
}

/** A 400 validation error about `source` (an older backend's unrecognised key). */
function rejectsKey(err: unknown, key: "source" | "checkIn"): boolean {
  if (!err || typeof err !== "object") {
    return false;
  }
  const { status, detail } = err as { status?: number; detail?: string };
  if (status !== 400) {
    return false;
  }
  // Only a rejection that names the key (an older backend's "Unrecognized key: source"): any other
  // 400 is a real error, and stripping the source would store a calculated figure as typed.
  return typeof detail === "string" && new RegExp(`\\b${key}\\b`, "i").test(detail);
}

/** A 409: an account in the save no longer takes that month (its bank fills it in, or it closed). */
const isMonthRefused = (err: unknown): boolean => err instanceof BackendError && err.status === 409;

/** The same payload without the check-in's started flag, for a backend that does not know it. */
const withoutCheckIn = (payload: SnapshotPayload): SnapshotPayload => {
  const { checkIn: _checkIn, ...rest } = payload;
  return rest;
};

/**
 * Saves one month through `PUT /snapshots/:month` on the same-origin `/api` proxy
 * and reloads the route's saved data. Resolves true on success, which the caller confirms in its own
 * sheet (a toast would cover the sheet's buttons); a failure leaves saved data as it was and raises
 * an error toast. A `quiet` save neither reloads nor raises one: the caller reports the outcome.
 *
 * `saved` is the route's saved rows. Each save sends their versions for the accounts it writes
 * (`If-Match`), or that it read none (`If-None-Match`), so a figure changed somewhere else since this page loaded is not overwritten: the
 * API answers 412, and this says so (also on a quiet save) and reloads the saved data. The caller
 * keeps what was typed, so it can be checked against the latest figure and saved again.
 */
export function useSaveSnapshot(saved?: ReadonlyArray<SavedSnapshotRow>): SaveSnapshot {
  const toast = useOptionalToast()?.toast;
  const revalidator = useRevalidator();
  const savedRef = useRef(saved);
  // The versions of rows this tab wrote since the loader last ran. Fresh loader data is the
  // latest truth (it may hold a change made somewhere else), so it replaces them.
  const written = useRef(new Map<string, string>());
  if (savedRef.current !== saved) {
    written.current.clear();
  }
  savedRef.current = saved;
  return useMemo<SaveSnapshot>(() => {
    const put = async (month: MonthKey, body: SnapshotPayload) => {
      const { ifMatch, ifNoneMatch } = snapshotCondition(
        month,
        body,
        savedRef.current,
        written.current,
      );
      const { etag } = await apiFetchVersioned(`/snapshots/${month}`, {
        schema: UpsertSnapshotResponse,
        method: "PUT",
        body,
        ifMatch,
        ifNoneMatch,
      });
      // The answer's ETag is the version of every row this request wrote.
      if (etag && parseEtag(etag)) {
        for (const v of body.values) {
          written.current.set(rowKey(month, v.accountId), etag);
        }
      }
    };
    const save = async ({ month, payload, quiet = false }: SaveSnapshotArgs) => {
      try {
        // Deploy order: a backend that does not know `source` or `checkIn` (CH-3) yet rejects it.
        // Save the same figures again without the key it names, and say nothing.
        let body = payload;
        for (let attempt = 0; ; attempt++) {
          try {
            await put(month, body);
            break;
          } catch (error) {
            if (attempt < 2 && body.checkIn !== undefined && rejectsKey(error, "checkIn")) {
              body = withoutCheckIn(body);
            } else if (attempt < 2 && hasSource(body) && rejectsKey(error, "source")) {
              body = withoutSource(body);
            } else {
              throw error;
            }
          }
        }
      } catch (error) {
        if (isConflict(error)) {
          toast?.({ ...CONFLICT_TOAST, tone: "warning" });
          void revalidator.revalidate();
        } else if (isMonthRefused(error)) {
          toast?.({ ...MONTH_REFUSED, tone: "warning" });
          void revalidator.revalidate();
        } else if (!quiet) {
          toast?.({ ...BALANCES_NOT_SAVED, tone: "danger" });
        }
        return false;
      }
      if (quiet) {
        return true;
      }
      void revalidator.revalidate();
      return true;
    };
    return Object.assign(save, { refresh: () => revalidator.revalidate() });
  }, [toast, revalidator]);
}
