import type { SaveBusinessDateRequest } from "@flump/api-contract";
import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * A deadline of a business, as typed. Flump never works one out. It belongs to the business, by the
 * foreign key the migration declares.
 */
@Entity("business_dates")
@Index("IDX_business_dates_business", ["businessId"])
@Check("CHK_business_dates_repeats", `"repeats" IN ('never', 'monthly', 'quarterly', 'yearly')`)
export class BusinessDate {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "business_id", type: "uuid" })
  businessId: string;

  @Column({ type: "varchar", length: 120 })
  name: string;

  @Column({ name: "due_on", type: "date" })
  dueOn: string;

  @Column({ type: "varchar", length: 10 })
  repeats: SaveBusinessDateRequest["repeats"];

  /** The day it was last done. One that never repeats is finished once this is set. */
  @Column({ name: "done_on", type: "date", nullable: true })
  doneOn: string | null;

  @Column({ type: "text", nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /** The version, for If-Match. Set by the service. */
  @Column({ name: "updated_at", type: "timestamptz", default: () => "now()" })
  updatedAt: Date;
}
