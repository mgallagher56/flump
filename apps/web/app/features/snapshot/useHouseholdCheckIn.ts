import type { HouseholdCheckInResponse } from "@flump/api-contract";
import { selectHouseholdCheckInOffer } from "@flump/finance-engine";
import type { HouseholdCheckInOffer } from "@flump/finance-engine";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BackendError } from "~/services/backend-error";
import type { CheckInAccountInput, CheckInStep } from "./checkInModel";

/** "failed": the server refused the match. "unconfirmed": it may still land, so nobody can say. */
export type HouseholdMatchFailure = "failed" | "unconfirmed";

export interface HouseholdCheckIn {
  /** What the household offers a step, or null: then the step is as it is for one person. */
  offer: (step: CheckInStep) => HouseholdCheckInOffer | null;
  /** Match the account to a shared one by its reference, or remove the match with null. */
  match: (accountId: string, ref: string | null) => Promise<boolean>;
  /** The account whose match is being saved. */
  savingId: string | null;
  failure: { accountId: string; kind: HouseholdMatchFailure } | null;
}

/** Their own file: few check-ins ask, so the page that holds the check-in does not carry them. */
const calls = () => import("./householdCheckInCalls");
const read = async (signal?: AbortSignal) => (await calls()).readHouseholdCheckIn(signal);

/**
 * The household's part of the monthly check-in (E34 C5): asked from the browser when a check-in
 * with a joint account opens, so it never holds the page. With the household switch off, in no
 * household, or when the read fails, every offer is null and the check-in is as it is for one
 * person. Nothing here saves a balance.
 */
export function useHouseholdCheckIn(
  open: boolean,
  month: string,
  accounts: ReadonlyArray<CheckInAccountInput>,
): HouseholdCheckIn {
  const [household, setHousehold] = useState<HouseholdCheckInResponse | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [failure, setFailure] = useState<HouseholdCheckIn["failure"]>(null);
  const byId = useMemo(
    () => new Map(accounts.map((a) => [String(a.id ?? "").toLowerCase(), a])),
    [accounts],
  );
  const ask = open && accounts.some((a) => a.ownership === "joint" && !a.connectionId);

  useEffect(() => {
    if (!ask) {
      return;
    }
    const controller = new AbortController();
    read(controller.signal)
      .then((answer) => {
        if (!controller.signal.aborted) {
          setHousehold(answer);
          setFailure(null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setHousehold(null);
          setFailure(null);
        }
      });
    return () => {
      controller.abort();
      // Nothing is kept for the next opening: the account may no longer be shared by then, and a
      // match that was not saved belongs to the opening it was made in.
      setHousehold(null);
      setFailure(null);
    };
  }, [ask]);

  const offer = useCallback(
    (step: CheckInStep) =>
      ask ? selectHouseholdCheckInOffer(step, byId.get(step.accountId), month, household) : null,
    [ask, byId, month, household],
  );

  const match = useCallback(async (accountId: string, ref: string | null) => {
    setSavingId(accountId);
    setFailure(null);
    let kind: HouseholdMatchFailure | null = null;
    try {
      await (await calls()).saveAccountMatch(accountId, ref);
    } catch (error) {
      const status = error instanceof BackendError ? error.status : undefined;
      kind = status !== undefined && status >= 400 && status < 500 ? "failed" : "unconfirmed";
    }
    // Read again whatever the answer: the account may no longer be shared, and a save with no
    // reply may have landed.
    try {
      const now = await read();
      setHousehold(now);
      const saved = now.matches.find((m) => m.accountId === accountId)?.ref ?? null;
      if (saved === ref) {
        kind = null;
      }
    } catch {
      // What is held may be out of date or no longer shared, so nothing is offered from it.
      setHousehold(null);
    }
    setFailure(kind ? { accountId, kind } : null);
    setSavingId(null);
    return kind === null;
  }, []);

  return { offer, match, savingId, failure };
}
