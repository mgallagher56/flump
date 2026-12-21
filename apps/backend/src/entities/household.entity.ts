import { Check, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";
import { numericTransformer } from "./numeric.transformer";

/**
 * A household of two people (E34 C3, AddHouseholds1795730000000). It holds no user id and owns no
 * personal data of either person: who is in it lives in `household_members`, and each person's
 * accounts stay their own rows. Made only when an invitation is accepted, and deleted when either
 * person leaves or is erased.
 */
@Entity("households")
@Check(
  "CHK_households_income_comparison",
  `"income_comparison_higher_slot" IS NULL OR ("income_comparison_higher_slot" IN (1, 2) AND "income_comparison_worked_out_at" IS NOT NULL)`,
)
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

  /**
   * The last answer to whose income is higher for the Child Benefit charge (E34 C6,
   * AddHouseholdIncomeComparison1797990000000): the slot (1 or 2) of the member with the higher
   * income, or null for equal or when never worked out. Kept so the answer is worked out again at
   * most once every 30 days (owner, 21 December 2026; DPIA 12B). A slot, not a user id. Goes with
   * the household on leaving or erasure; switching the comparison off and on keeps it.
   */
  @Column({ name: "income_comparison_higher_slot", type: "smallint", nullable: true })
  incomeComparisonHigherSlot: number | null;

  /** When that answer was worked out, or null when it never has been. */
  @Column({ name: "income_comparison_worked_out_at", type: "timestamptz", nullable: true })
  incomeComparisonWorkedOutAt: Date | null;
}
