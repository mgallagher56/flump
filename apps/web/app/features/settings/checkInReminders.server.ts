import { CHECK_IN_REMINDER_CONSENT, CheckInRemindersResponse } from "@flump/api-contract";
import { data } from "react-router";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isTermsNotAccepted } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { CHECK_IN_REMINDERS_INTENT } from "./checkInReminders";
import type { CheckInRemindersActionData } from "./checkInReminders";

/**
 * GET /check-in-reminders: whether the server can send reminder emails and the person's choice.
 * Any failure (an older backend answers 404) gives null, so no switch shows: never an opt-in that
 * does nothing.
 */
export function readCheckInReminders(
  accessToken: string,
  signal?: AbortSignal,
): Promise<CheckInRemindersResponse | null> {
  return backendFetch("/check-in-reminders", {
    accessToken,
    signal,
    schema: CheckInRemindersResponse,
  }).catch((): null => null);
}

/**
 * Settings action handler for `intent=check-in-reminders`: turns reminder emails on (with the
 * version of the consent wording the switch shows) or off via `PUT /check-in-reminders`.
 */
export async function checkInRemindersAction(accessToken: string, form: FormData) {
  const raw = form.get("optedIn");
  if (raw !== "true" && raw !== "false") {
    return data<CheckInRemindersActionData>(
      { intent: CHECK_IN_REMINDERS_INTENT, ok: false },
      { status: 400 },
    );
  }
  const optedIn = raw === "true";
  try {
    const reminders = await backendFetch("/check-in-reminders", {
      accessToken,
      method: "PUT",
      body: optedIn ? { optedIn, consentVersion: CHECK_IN_REMINDER_CONSENT.version } : { optedIn },
      schema: CheckInRemindersResponse,
    });
    return data<CheckInRemindersActionData>({
      intent: CHECK_IN_REMINDERS_INTENT,
      ok: true,
      reminders,
    });
  } catch (error) {
    if (!(error instanceof BackendError) || isTermsNotAccepted(error)) {
      throwRouteError(error);
    }
    return data<CheckInRemindersActionData>(
      { intent: CHECK_IN_REMINDERS_INTENT, ok: false },
      { status: error.status ?? 502 },
    );
  }
}
