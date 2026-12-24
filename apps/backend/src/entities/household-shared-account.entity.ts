import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * One account its owner shares with their household (E34 C4,
 * AddHouseholdSharedAccounts1797813590000). Nothing is shared until its owner shares it (G2), and
 * only the owner can: `userId` is the account's owner, checked against `accounts.user_id` in the
 * same statement that writes the row. Both foreign keys cascade: closing the household
 * (FK_household_shared_accounts_household) or deleting the account
 * (FK_household_shared_accounts_account) removes the share. Marking the account as closed removes it
 * too (closeAccountWith), so a reopened account is private until shared again. Balances from before
 * `sharesFrom` stay private unless the owner turns `includesPast` on
 * (AddHouseholdSharedAccountPast1798595000000). Read only through
 * householdVisibleAccounts (modules/household/household-visibility.ts) and the person's own export.
 */
@Entity("household_shared_accounts")
@Index("IDX_household_shared_accounts_account_id", ["accountId"])
@Index("IDX_household_shared_accounts_user_id", ["userId"])
@Index("UQ_household_shared_accounts_share_ref", ["shareRef"], { unique: true })
export class HouseholdSharedAccount {
  @PrimaryColumn({ name: "household_id", type: "uuid" })
  householdId: string;

  @PrimaryColumn({ name: "account_id", type: "uuid" })
  accountId: string;

  @Column({ name: "user_id", type: "varchar" })
  userId: string;

  /** The first day of the London month this sharing began in. */
  @Column({
    name: "shares_from",
    type: "date",
    default: () => "date_trunc('month', now() AT TIME ZONE 'Europe/London')::date",
  })
  sharesFrom: string;

  /** Whether balances from before `sharesFrom` are shared too: only by the owner's own choice. */
  @Column({ name: "includes_past", type: "boolean", default: false })
  includesPast: boolean;

  /**
   * A random reference made when the account is shared (E34 C5,
   * AddHouseholdAccountMatches1798616000000), so the other member can match their own account to
   * this one without ever being sent its id. A new share has a new one, so stopping sharing ends
   * every match.
   */
  @Column({ name: "share_ref", type: "uuid", default: () => "gen_random_uuid()" })
  shareRef: string;
}
