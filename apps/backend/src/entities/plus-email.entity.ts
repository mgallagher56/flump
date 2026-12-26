import { Check, Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

export type PlusEmailKind = "reminder" | "early_reminder" | "renewed" | "cancelled";

export type PlusEmailOutcome = "sent" | "no_address" | "address_rejected" | "not_needed";

@Entity("plus_emails")
@Index("IDX_plus_emails_user", ["userId"])
@Check("CHK_plus_emails_kind", `"kind" IN ('reminder', 'early_reminder', 'renewed', 'cancelled')`)
@Check(
  "CHK_plus_emails_outcome",
  `"outcome" IN ('sent', 'no_address', 'address_rejected', 'not_needed')`,
)
export class PlusEmail {
  @PrimaryColumn({ name: "provider_ref", type: "varchar", length: 255 })
  providerRef: string;

  @PrimaryColumn({ name: "kind", type: "varchar", length: 16 })
  kind: PlusEmailKind;

  @PrimaryColumn({ name: "about_at", type: "timestamptz" })
  aboutAt: Date;

  @Column({ name: "user_id", type: "varchar" })
  userId: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @Column({ name: "sent_at", type: "timestamptz", nullable: true })
  sentAt: Date | null;

  @Column({ name: "outcome", type: "text", nullable: true })
  outcome: PlusEmailOutcome | null;
}
