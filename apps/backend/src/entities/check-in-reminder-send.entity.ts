import { Check, Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

/** How a reminder ended: sent, no address at WorkOS, or the provider refused the address. */
export type CheckInReminderOutcome = "sent" | "no_address" | "address_rejected";

/**
 * One monthly check-in reminder email for one person and one Europe/London month ("YYYY-MM"),
 * claimed before the send and closed after it (AddCheckInReminders1797800200000). The key makes it
 * a database fact that nobody gets two reminders in a month. A claimed row with no outcome is a
 * send that may not have finished: a later run retries it with the same Idempotency-Key. No
 * address is stored. Deleted with the account; kept on a financial reset.
 */
@Entity("check_in_reminder_sends")
@Check("CHK_check_in_reminder_sends_month", `"month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`)
@Check(
  "CHK_check_in_reminder_sends_outcome",
  `"outcome" IN ('sent', 'no_address', 'address_rejected')`,
)
export class CheckInReminderSend {
  @PrimaryColumn({ name: "user_id", type: "varchar" })
  userId: string;

  @PrimaryColumn({ name: "month", type: "char", length: 7 })
  month: string;

  /** When a run took this person for this month, before the email went. */
  @CreateDateColumn({ name: "claimed_at", type: "timestamptz" })
  claimedAt: Date;

  /** When the provider accepted the email; null until then. */
  @Column({ name: "sent_at", type: "timestamptz", nullable: true })
  sentAt: Date | null;

  @Column({ name: "outcome", type: "text", nullable: true })
  outcome: CheckInReminderOutcome | null;
}
