import type { CheckInRemindersResponse } from "@flump/api-contract";

/** Settings route action intent for the check-in reminder email switch. */
export const CHECK_IN_REMINDERS_INTENT = "check-in-reminders" as const;

export type CheckInRemindersActionData =
  | { intent: typeof CHECK_IN_REMINDERS_INTENT; ok: true; reminders: CheckInRemindersResponse }
  | { intent: typeof CHECK_IN_REMINDERS_INTENT; ok: false };
