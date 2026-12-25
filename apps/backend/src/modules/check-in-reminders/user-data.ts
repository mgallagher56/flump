import { CheckInReminderConsent } from "../../entities/check-in-reminder-consent.entity";
import { CheckInReminderSend } from "../../entities/check-in-reminder-send.entity";
import { GIVEN_ONCE, OWNER, table } from "../../user-data/user-data";

export const CHECK_IN_REMINDER_CONSENT = table({
  entity: CheckInReminderConsent,
  key: "checkInReminderConsent",
  deleteOnErasure: true,
  export: {
    shape: "object",
    columns: [
      "optedIn",
      "consentedAt",
      "consentVersion",
      "optedOutAt",
      "optOutSource",
      "updatedAt",
    ],
    excluded: {
      userId: GIVEN_ONCE,
      unsubscribeToken:
        "the secret in the reminder email's unsubscribe link; it only turns reminders off, and an export file is often shared, so it stays out",
    },
    orderBy: ["updatedAt"],
    batchSize: 1,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason:
      "a consent to reminder emails is not financial data; a reset must not turn reminders off or on",
  },
  valueMap: {
    facts: {
      optedIn: "check-in-reminder-consent",
      consentedAt: "check-in-reminder-consent",
      consentVersion: "check-in-reminder-consent",
      optedOutAt: "check-in-reminder-consent",
      optOutSource: "check-in-reminder-consent",
    },
    notFacts: {
      userId: OWNER,
      unsubscribeToken:
        "the unsubscribe link's secret, made on each opt-in; a means of turning reminders off, not a fact",
      updatedAt: "bookkeeping: when the row last changed",
    },
  },
});

export const CHECK_IN_REMINDER_SENDS = table({
  entity: CheckInReminderSend,
  key: "checkInReminderSends",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: ["month", "claimedAt", "sentAt", "outcome"],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["month"],
    batchSize: 500,
    holds: "bookkeeping",
  },
  reset: {
    kind: "keep",
    reason:
      "the record of which reminder emails were sent is not financial data; without it a reset could send a second reminder in the same month",
  },
  valueMap: {
    facts: {
      claimedAt: "check-in-reminder-sent",
      sentAt: "check-in-reminder-sent",
      outcome: "check-in-reminder-sent",
    },
    notFacts: {
      userId: OWNER,
      month: "the Europe/London month the reminder was for, part of the key",
    },
  },
});
