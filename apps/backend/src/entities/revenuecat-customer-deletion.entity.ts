import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * Durable clean-up queue of RevenueCat customers whose Flump account was deleted. Account deletion
 * writes the row in its own transaction and `RevenueCatCleanup` removes it once RevenueCat says the
 * customer is gone.
 *
 * RevenueCat knows a customer by the Flump user id (the phone's `Purchases.logIn`), so unlike the
 * Stripe queue this one holds that id, for only as long as the deletion takes.
 */
@Entity("revenuecat_customer_deletions")
@Index("IDX_revenuecat_customer_deletions_due_at", ["dueAt"])
export class RevenueCatCustomerDeletion {
  /** RevenueCat's app user id: the erased account's Flump user id. */
  @PrimaryColumn({ name: "app_user_id", type: "varchar", length: 255 })
  appUserId: string;

  /** Not before this time. A clean-up run pushes it on while it works, as a lease. */
  @Column({ name: "due_at", type: "timestamptz" })
  dueAt: Date;

  /** Failed deletion tries, for the log only. */
  @Column({ name: "attempts", type: "integer", default: 0 })
  attempts: number;
}
