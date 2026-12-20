import type { Mailer } from "../../mail/mailer";
import { readWebOrigin } from "../imports/review-url";

type Env = Record<string, string | undefined>;

/**
 * The owner's switch for check-in reminder emails (E30 O2: no reminders until the PECR opinion
 * lands). Off unless CHECK_IN_REMINDERS_ENABLED is exactly true (the env schema allows only true
 * or false). Read at each call, so a change needs no restart where the platform allows one.
 */
export function checkInRemindersSwitchOn(env: Env): boolean {
  return env.CHECK_IN_REMINDERS_ENABLED?.trim().toLowerCase() === "true";
}

/**
 * Whether reminders can be offered and sent: the mailer is set up (RESEND_API_KEY and MAIL_FROM),
 * the owner's switch is on, and the web origin is known, since every email must carry a working
 * unsubscribe link (D12). While false the apps show no switch and the scheduler sends nothing.
 */
export function checkInRemindersAvailable(mailer: Pick<Mailer, "configured">, env: Env): boolean {
  return mailer.configured && checkInRemindersSwitchOn(env) && readWebOrigin(env) !== null;
}
