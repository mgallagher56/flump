import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * Durable clean-up queue of Stripe customers whose Flump account was deleted.
 * Queued atomically via trigger when `billing_customers` is deleted, then drained out-of-band
 * by `StripeCleanup` (cancelling subscriptions immediately and deleting the Stripe customer).
 */
@Entity("stripe_customer_deletions")
@Index("IDX_stripe_customer_deletions_due_at", ["dueAt"])
export class StripeCustomerDeletion {
  @PrimaryColumn({ name: "stripe_customer_id", type: "varchar", length: 128 })
  stripeCustomerId: string;

  /** Not before this time. A clean-up run pushes it on while it works, as a lease. */
  @Column({ name: "due_at", type: "timestamptz" })
  dueAt: Date;

  /** Failed deletion tries, for the log only. */
  @Column({ name: "attempts", type: "integer", default: 0 })
  attempts: number;
}
