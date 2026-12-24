import type { HouseholdRetirementMember } from "@flump/finance-engine";
import { Check, Column, Entity, PrimaryColumn, Unique } from "typeorm";

/** One member's estimate without whose it is: that depends on who is looking. */
export type KeptRetirementEstimate = Omit<HouseholdRetirementMember, "addedBy">;

/**
 * One person in a household (E34 C3, AddHouseholds1795730000000). Two equal people: no role and no
 * "created by" (G6). One household per person (`UQ_household_members_user_id`) and two people at
 * most (`UQ_household_members_household_slot` with slot 1 or 2), both enforced by the database.
 * FK_household_members_household: households(id) ON DELETE CASCADE, so closing a household removes
 * both rows. Read only inside modules/household and the privacy services (backend law
 * check-household-members).
 */
@Entity("household_members")
@Unique("UQ_household_members_user_id", ["userId"])
@Unique("UQ_household_members_household_slot", ["householdId", "slot"])
@Check("CHK_household_members_slot", `"slot" IN (1, 2)`)
@Check(
  "CHK_household_members_retirement_estimate",
  `"retirement_estimate" IS NULL OR "retirement_estimate_at" IS NOT NULL`,
)
export class HouseholdMember {
  @PrimaryColumn({ name: "household_id", type: "uuid" })
  householdId: string;

  @PrimaryColumn({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ type: "smallint" })
  slot: number;

  /**
   * Retired (owner, 22 December 2026): it shared every joint account at once. Always false, never
   * written or read. The column stays so a backend from before the change still runs beside this one.
   */
  @Column({ name: "shares_joint_summary", type: "boolean", default: false })
  sharesJointSummary: boolean;

  /**
   * Whether this person shares their own retirement estimate with the household (E34 C6,
   * AddHouseholdRetirement1797914827361). Off by default (G2); goes with this row on leaving.
   */
  @Column({ name: "shares_retirement_estimate", type: "boolean", default: false })
  sharesRetirementEstimate: boolean;

  /**
   * Whether this person lets the household compare their income for the Child Benefit charge (E34
   * C6, AddHouseholdIncomeComparison1797990000000). Off by default (G2); goes with this row on
   * leaving. Only which income is higher is ever told, never an amount.
   */
  @Column({ name: "shares_income_comparison", type: "boolean", default: false })
  sharesIncomeComparison: boolean;

  /**
   * Whether this person shares the housing line Budget adds from their saved rent or mortgage (E34
   * C5, AddHouseholdSharedBudget1798481000000). That line has no row of its own, so its share is
   * kept here. Off by default (G2); goes with this row on leaving.
   */
  @Column({ name: "shares_housing_line", type: "boolean", default: false })
  sharesHousingLine: boolean;

  /**
   * This person's estimate as the household view reads it, worked out at most once every 30 days
   * (owner, 24 December 2026; DPIA 12F). Kept unread while they do not share. A financial data reset
   * clears it and keeps the time, so a reset does not start the 30 days again.
   */
  @Column({ name: "retirement_estimate", type: "jsonb", nullable: true })
  retirementEstimate: KeptRetirementEstimate | null;

  /** When it was worked out. Never sent or exported: it can show the other person's activity (G4). */
  @Column({ name: "retirement_estimate_at", type: "timestamptz", nullable: true })
  retirementEstimateAt: Date | null;

  /**
   * When the household began (both rows are written in one statement, so the same for both). Read
   * only by this person's own export; never returned by the API or shown to the other person (G4).
   */
  @Column({ name: "joined_at", type: "timestamptz", default: () => "now()" })
  joinedAt: Date;
}
