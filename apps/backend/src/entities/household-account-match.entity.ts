import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * One of a person's own joint accounts that they say is the same as one the other household member
 * shares (E34 C5, AddHouseholdAccountMatches1798616000000), so their check-in can offer that
 * balance. `userId` is the person who made the match and owns `accountId`; the other member is never
 * told. Both foreign keys cascade: the match goes with the person's own account
 * (FK_household_account_matches_account) and with the other member's share
 * (FK_household_account_matches_share), which goes when they stop sharing or the household closes.
 * Read only through householdCheckInSources (modules/household/household-visibility.ts) and the
 * person's own export.
 */
@Entity("household_account_matches")
@Index("IDX_household_account_matches_share_ref", ["shareRef"])
@Index("IDX_household_account_matches_user_id", ["userId"])
export class HouseholdAccountMatch {
  @PrimaryColumn({ name: "account_id", type: "uuid" })
  accountId: string;

  @Column({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ name: "share_ref", type: "uuid" })
  shareRef: string;
}
