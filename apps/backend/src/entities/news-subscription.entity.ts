import { Check, Column, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

export type NewsSubscriptionSource = "sign_up" | "settings" | "site";
/** `resend`: the link in an email, the mail app's own button, or the owner at Resend. */
export type NewsUnsubscribeSource = "settings" | "resend";

/**
 * One person's choice about news and offers by email (AddNewsEmails1798470000000). Opt-in only. The
 * list itself is at Resend: a row holds Resend's contact id and never an address. `user_id` is null
 * for someone who joined on the website with no account.
 *
 * Deleting a row that names a contact queues that contact for deletion at Resend (a trigger writes
 * `resend_contact_deletions`), so an erasure and the 12-month purge both reach Resend.
 */
@Entity("news_subscriptions")
@Check("CHK_news_subscriptions_source", `"source" IN ('sign_up', 'settings', 'site')`)
@Check(
  "CHK_news_subscriptions_unsubscribe_source",
  `"unsubscribe_source" IN ('settings', 'resend')`,
)
@Check("CHK_news_subscriptions_address_code", `"address_code" IS NULL OR "user_id" IS NULL`)
@Check(
  "CHK_news_subscriptions_left",
  `"subscribed" = ("unsubscribed_at" IS NULL) AND "subscribed" = ("unsubscribe_source" IS NULL)`,
)
@Index("IDX_news_subscriptions_sync_due_at", ["syncDueAt"], { where: `"sync_due_at" IS NOT NULL` })
export class NewsSubscription {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Index("UQ_news_subscriptions_user_id", { unique: true })
  @Column({ name: "user_id", type: "varchar", nullable: true })
  userId: string | null;

  /** Resend's contact id; null until Resend has the person, and again once it has forgotten them. */
  @Index("UQ_news_subscriptions_contact_id", { unique: true })
  @Column({ name: "contact_id", type: "varchar", length: 64, nullable: true })
  contactId: string | null;

  /**
   * For a website sign-up only: a keyed one-way code of its address (newsAddressCode). Gone once the
   * row belongs to an account.
   */
  @Index("UQ_news_subscriptions_address_code", { unique: true })
  @Column({ name: "address_code", type: "varchar", length: 64, nullable: true })
  addressCode: string | null;

  @Column({ name: "subscribed", type: "boolean" })
  subscribed: boolean;

  /** When the person last joined, and the version of the wording they saw (NEWS_EMAIL_CONSENT). */
  @Column({ name: "consented_at", type: "timestamptz" })
  consentedAt: Date;

  @Column({ name: "consent_version", type: "varchar", length: 64 })
  consentVersion: string;

  @Column({ name: "source", type: "varchar", length: 16 })
  source: NewsSubscriptionSource;

  /** When the person last left; cleared when they join again. */
  @Column({ name: "unsubscribed_at", type: "timestamptz", nullable: true })
  unsubscribedAt: Date | null;

  @Column({ name: "unsubscribe_source", type: "varchar", length: 16, nullable: true })
  unsubscribeSource: NewsUnsubscribeSource | null;

  /** Set while Resend has yet to be told of a change; pushed on, as a lease, while it is told. */
  @Column({ name: "sync_due_at", type: "timestamptz", nullable: true })
  syncDueAt: Date | null;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
