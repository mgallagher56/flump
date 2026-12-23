import { HouseholdCheckInResponse, UpdateHouseholdAccountMatchResponse } from "@flump/api-contract";
import { apiFetch } from "~/services/api-client";

/** The read is an extra on the check-in, so a slow backend drops it. */
const TIMEOUT_MS = 2000;

/** What the household offers the check-in (E34 C5). */
export const readHouseholdCheckIn = (signal?: AbortSignal) =>
  apiFetch("/household/check-in", {
    schema: HouseholdCheckInResponse,
    signal,
    timeoutMs: TIMEOUT_MS,
  });

/** Matches the person's own joint account to a shared one, or removes the match with null. */
export const saveAccountMatch = (accountId: string, ref: string | null) =>
  apiFetch("/household/account-matches", {
    method: "POST",
    body: { accountId, ref },
    schema: UpdateHouseholdAccountMatchResponse,
  });
