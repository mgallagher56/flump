import type { SplitActivityKind, SplitCostChange } from "@flump/api-contract";
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";
import { numericTransformer } from "./numeric.transformer";

/** One change in a group, and what it was before, so the group can see who did what. */
@Entity("split_activity")
@Index("IDX_split_activity_group_created", ["groupId", "createdAt"])
@Index("IDX_split_activity_by", ["byId"])
@Index("IDX_split_activity_cost", ["costId"])
@Index("IDX_split_activity_person", ["personId"])
export class SplitActivity {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "group_id", type: "uuid" })
  groupId: string;

  @Column({ type: "varchar", length: 20 })
  kind: SplitActivityKind;

  @Column({ name: "by_id", type: "uuid", nullable: true })
  byId: string | null;

  @Column({ name: "cost_id", type: "uuid", nullable: true })
  costId: string | null;

  @Column({ name: "person_id", type: "uuid", nullable: true })
  personId: string | null;

  /** What the cost was for before the change. Encrypted when stored (NAME_COLUMNS). */
  @Column({ type: "text", nullable: true })
  what: string | null;

  @Column("decimal", { precision: 12, scale: 2, nullable: true, transformer: numericTransformer })
  amount: number | null;

  @Column({ type: "jsonb", default: () => `'[]'` })
  changed: Array<SplitCostChange>;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}
