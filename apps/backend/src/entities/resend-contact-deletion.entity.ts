import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * Resend contacts waiting to be deleted: written by the trigger on `news_subscriptions` and by the
 * mailing list's own code, removed once Resend says the contact is gone (NewsEmailsSync). Holds
 * Resend's id only, nothing that names the person.
 */
@Entity("resend_contact_deletions")
@Index("IDX_resend_contact_deletions_due_at", ["dueAt"])
export class ResendContactDeletion {
  @PrimaryColumn({ name: "contact_id", type: "varchar", length: 64 })
  contactId: string;

  /** Not before this time. A run pushes it on while it works, as a lease. */
  @Column({ name: "due_at", type: "timestamptz" })
  dueAt: Date;
}
