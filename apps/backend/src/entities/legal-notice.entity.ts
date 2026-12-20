import { Check, Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

/** Why a person was recorded without an email: no address at WorkOS, or the provider refused it. */
export type LegalNoticeSkippedReason = "no_address" | "address_rejected";

/**
 * One legal change notice for one person: which document (the terms of use or the privacy notice),
 * which version, when it was claimed, and then when it was sent or why it was skipped
 * (AddLegalNotices1797800000000). One row per user, document and version, so a resumed or repeated
 * send never emails anyone twice about the same version. A claimed row with neither outcome is a
 * send that may not have finished: a later run retries it with the same Idempotency-Key. No address
 * is stored: it is read from WorkOS when the email is sent. Deleted with the account; kept on a
 * financial reset.
 */
@Entity("legal_notices")
@Check("CHK_legal_notices_document", `"document" IN ('terms', 'privacy')`)
@Check("CHK_legal_notices_skipped_reason", `"skipped_reason" IN ('no_address', 'address_rejected')`)
@Check("CHK_legal_notices_one_outcome", `"sent_at" IS NULL OR "skipped_reason" IS NULL`)
export class LegalNotice {
  @PrimaryColumn({ name: "user_id", type: "varchar" })
  userId: string;

  /** `LEGAL_PAGES` key: `terms` or `privacy`. */
  @PrimaryColumn({ name: "document", type: "varchar", length: 16 })
  document: string;

  /** The `LEGAL_PAGES` version the email was about. */
  @PrimaryColumn({ name: "version", type: "varchar", length: 16 })
  version: string;

  /** When a send took this person, before the email went. */
  @CreateDateColumn({ name: "claimed_at", type: "timestamptz" })
  claimedAt: Date;

  /** When the provider accepted the email; null until then. */
  @Column({ name: "sent_at", type: "timestamptz", nullable: true })
  sentAt: Date | null;

  /** Set instead of `sentAt` when the person cannot be emailed. */
  @Column({ name: "skipped_reason", type: "varchar", length: 16, nullable: true })
  skippedReason: LegalNoticeSkippedReason | null;
}
