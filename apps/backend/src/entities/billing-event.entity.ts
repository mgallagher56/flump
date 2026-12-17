import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

/**
 * Webhook idempotency log. Inserted first inside the same transaction as the grant effects so a
 * failure rolls back and Stripe retries cleanly, while a duplicate event id is ignored with 200.
 */
@Entity("billing_events")
export class BillingEvent {
  @PrimaryColumn({ name: "event_id", type: "varchar", length: 255 })
  eventId: string;

  @Column({ type: "varchar", length: 128 })
  type: string;

  @CreateDateColumn({ name: "received_at", type: "timestamptz" })
  receivedAt: Date;
}
