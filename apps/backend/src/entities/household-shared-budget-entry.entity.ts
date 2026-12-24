import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * One budget line its owner shares with their household (E34 C5,
 * AddHouseholdSharedBudget1798481000000). Nothing is shared until its owner shares it (G2), and
 * only the owner can: `userId` is the line's owner, checked against `budget_entries.user_id` in the
 * same statement that writes the row. An income line is never shared. Both foreign keys cascade:
 * closing the household (FK_household_shared_budget_entries_household) or deleting the line
 * (FK_household_shared_budget_entries_entry) removes the share. Read only through
 * householdBudgetSources (modules/household/household-visibility.ts), the person's own export and
 * the owner's own import review (modules/imports/set-up-matches.ts).
 */
@Entity("household_shared_budget_entries")
@Index("IDX_household_shared_budget_entries_entry_id", ["budgetEntryId"])
@Index("IDX_household_shared_budget_entries_user_id", ["userId"])
export class HouseholdSharedBudgetEntry {
  @PrimaryColumn({ name: "household_id", type: "uuid" })
  householdId: string;

  @PrimaryColumn({ name: "budget_entry_id", type: "uuid" })
  budgetEntryId: string;

  @Column({ name: "user_id", type: "varchar" })
  userId: string;
}
