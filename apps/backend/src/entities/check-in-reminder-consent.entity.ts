import { Check, Column, Entity, Index, PrimaryColumn, UpdateDateColumn } from "typeorm";

/** Where a person turned reminders off: the Settings switch or the email's unsubscribe link. */
export type CheckInReminderOptOutSource = "settings" | "email_link";

/**
 * A person's choice about monthly check-in reminder emails (E30 PR3, D12), one row per person
 * (AddCheckInReminders1797920000000). Opt-in only: no row, or `opted_in` false, means no email.
 * The consent record is `consented_at` with the `consent_version` of the wording the person saw
 * (CHECK_IN_REMINDER_CONSENT); a withdrawal keeps them and sets `opted_out_at` and where it came
 * from. Deleted with the account; kept on a financial reset (it is not financial data).
 *
 * `unsubscribe_token` is the secret in the email's unsubscribe link: 32 random bytes, base64url,
 * new on each opt-in. It is stored as it is, not hashed, because all it can do is turn reminders
 * off for its owner (a capability no worse than the email itself), and the email must carry it.
 */
@Entity("check_in_reminder_consents")
@Check("CHK_check_in_reminder_consents_source", `"opt_out_source" IN ('settings', 'email_link')`)
export class CheckInReminderConsent {
  @PrimaryColumn({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ name: "opted_in", type: "boolean", default: false })
  optedIn: boolean;

  /** When the person last turned reminders on. */
  @Column({ name: "consented_at", type: "timestamptz", nullable: true })
  consentedAt: Date | null;

  /** The version of the wording the person saw when they turned reminders on. */
  @Column({ name: "consent_version", type: "text", nullable: true })
  consentVersion: string | null;

  /** When the person last turned reminders off; cleared by a new opt-in. */
  @Column({ name: "opted_out_at", type: "timestamptz", nullable: true })
  optedOutAt: Date | null;

  @Column({ name: "opt_out_source", type: "text", nullable: true })
  optOutSource: CheckInReminderOptOutSource | null;

  /** The unsubscribe link's secret (see the class comment). Never logged. */
  @Index("UQ_check_in_reminder_consents_token", { unique: true })
  @Column({ name: "unsubscribe_token", type: "text", nullable: true })
  unsubscribeToken: string | null;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
