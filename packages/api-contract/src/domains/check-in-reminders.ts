import { z } from "zod";

/**
 * Monthly check-in reminder emails (E30 PR3, 20 Dec 2026). Opt-in only (D12): the email carries no
 * figures and has a one-click unsubscribe. Sending is off on the server until the owner turns it on
 * (CHECK_IN_REMINDERS_ENABLED and the mailer, O2); while it is off `available` is false and the apps
 * show no switch at all.
 */

/**
 * The wording a person agrees to when they turn reminders on, versioned: the server records the
 * version with the consent and refuses an opt-in that names another one. A change to the label or
 * the hint is a new version. The copy is signed off (Fable decider, 20 Dec 2026); it lives here only.
 */
export const CHECK_IN_REMINDER_CONSENT = {
  version: "check-in-reminders-1",
  label: "Email me a reminder",
  hint: "One email a month, on or after your check-in day, if you have not done that month's check-in yet. The email has no figures in it. You can stop them at any time.",
} as const;

/**
 * GET and PUT /check-in-reminders response. `available`: the server can send reminders (the mailer
 * is set up and the owner's switch is on); false hides the switch. `optedIn`: the person's own
 * choice. An older backend has no route; a reader treats that as not available.
 */
export const CheckInRemindersResponse = z.strictObject({
  available: z.boolean(),
  optedIn: z.boolean(),
});
export type CheckInRemindersResponse = z.infer<typeof CheckInRemindersResponse>;

/**
 * PUT /check-in-reminders. Turning on needs `consentVersion`, the version of the wording shown
 * (CHECK_IN_REMINDER_CONSENT.version); the server answers 409 `consent_outdated` for any other.
 * Turning off needs nothing and always works.
 */
export const UpdateCheckInRemindersRequest = z
  .strictObject({
    optedIn: z.boolean(),
    consentVersion: z.string().min(1).max(64).optional(),
  })
  .refine((v) => !v.optedIn || v.consentVersion !== undefined, {
    message: "consentVersion is required to turn reminders on",
    path: ["consentVersion"],
  });
export type UpdateCheckInRemindersRequest = z.infer<typeof UpdateCheckInRemindersRequest>;

/**
 * POST /check-in-reminders/unsubscribe, public: the token from a reminder email's link. It can only
 * turn reminders off. Always 204, whether or not the token matched anyone.
 */
export const UnsubscribeCheckInRemindersRequest = z.strictObject({
  token: z.string().min(1).max(128),
});
export type UnsubscribeCheckInRemindersRequest = z.infer<typeof UnsubscribeCheckInRemindersRequest>;
