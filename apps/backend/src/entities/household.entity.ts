import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";
import { numericTransformer } from "./numeric.transformer";

/**
 * A household of two people (E34 C3, AddHouseholds1795730000000). It holds no user id and owns no
 * personal data of either person: who is in it lives in `household_members`, and each person's
 * accounts stay their own rows. Made only when an invitation is accepted, and deleted when either
 * person leaves or is erased.
 */
@Entity("households")
export class Household {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  /**
   * The household's own yearly retirement target in today's prices, or null when none is set (E34
   * C6, AddHouseholdRetirement1797914827361). Either member sets or clears it; who did is not
   * stored (G4, G6). Goes with the household on leaving or erasure.
   */
  @Column({
    name: "retirement_target_yearly_gbp",
    type: "numeric",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  retirementTargetYearlyGbp: number | null;
}
