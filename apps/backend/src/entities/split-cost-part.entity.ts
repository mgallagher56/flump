import { Check, Column, Entity, Index, PrimaryColumn } from "typeorm";
import { numericTransformer } from "./numeric.transformer";

/** One person's part of a cost. The parts of a cost always add up to its amount. */
@Entity("split_cost_parts")
@Index("IDX_split_cost_parts_person", ["personId"])
@Check("CHK_split_cost_parts_bounds", `"amount" >= 0 AND ("shares" IS NULL OR "shares" > 0)`)
export class SplitCostPart {
  @PrimaryColumn({ name: "cost_id", type: "uuid" })
  costId: string;

  @PrimaryColumn({ name: "person_id", type: "uuid" })
  personId: string;

  @Column("decimal", { precision: 12, scale: 2, transformer: numericTransformer })
  amount: number;

  /** How many shares, when the cost is split by shares. */
  @Column({ type: "integer", nullable: true })
  shares: number | null;
}
