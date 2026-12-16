import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

/**
 * Maps a Flump user id to their Stripe customer id. One customer per user.
 * Deleting a row queues `stripe_customer_id` in `stripe_customer_deletions` via a database
 * trigger so Stripe cancellation and customer deletion are retried out-of-band on account erasure.
 */
@Entity("billing_customers")
export class BillingCustomer {
  @PrimaryColumn({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ name: "stripe_customer_id", type: "varchar", length: 128, unique: true })
  stripeCustomerId: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
