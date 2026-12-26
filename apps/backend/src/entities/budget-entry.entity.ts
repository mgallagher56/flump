import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

// A user's budget entries in creation order. (AddUserIdIndexes1794358100000)
@Index("IDX_budget_entries_user_created", ["userId", "createdAt"])
// E34 C1 (migration AddBudgetEntryJointShare1795350000000). Declared here too so a
// synchronize-built dev database keeps them.
@Check("CHK_budget_entries_ownership", `"ownership" IN ('sole', 'joint')`)
// One home per value (migration BudgetEntryShareOneHome1795570000000): a joint share is 1 to 99,
// a sole line holds no share, and a take-home, savings or debt line takes its share from its link.
@Check(
  "CHK_budget_entries_share_percent",
  `"share_percent" IS NULL OR ("share_percent" >= 1 AND "share_percent" <= 99)`,
)
@Check("CHK_budget_entries_sole_no_share", `"ownership" = 'joint' OR "share_percent" IS NULL`)
@Check(
  "CHK_budget_entries_linked_no_share",
  `"link_kind" IS NULL OR "link_kind" = 'housing' OR ("ownership" = 'sole' AND "share_percent" IS NULL)`,
)
// System audit decision 1 (migrations AddBudgetEntryLinkKind1795440000000 and, for the savings
// and debt kinds, LinkBudgetLinesToAccounts1795490000000).
@Check(
  "CHK_budget_entries_link_kind",
  `"link_kind" IS NULL OR "link_kind" IN ('take_home', 'housing', 'savings', 'debt')`,
)
// Only a savings or debt line names an account.
@Check(
  "CHK_budget_entries_link_account",
  `"link_account_id" IS NULL OR ("link_kind" IS NOT NULL AND "link_kind" IN ('savings', 'debt'))`,
)
// Budget lines with dates (migration AddBudgetEntryDates1798100000000): real months in order, and a
// list of changes that a linked line (its amount lives with the fact) never holds.
@Check(
  "CHK_budget_entries_months",
  `("start_month" IS NULL OR "start_month" ~ '^[12][0-9]{3}-(0[1-9]|1[0-2])$')
   AND ("end_month" IS NULL OR "end_month" ~ '^[12][0-9]{3}-(0[1-9]|1[0-2])$')
   AND ("start_month" IS NULL OR "end_month" IS NULL OR "start_month" <= "end_month")`,
)
@Check("CHK_budget_entries_amount_changes_array", `jsonb_typeof("amount_changes") = 'array'`)
@Check(
  "CHK_budget_entries_linked_no_amount_changes",
  `"link_kind" IS NULL OR "amount_changes" = '[]'::jsonb`,
)
@Check(
  "CHK_budget_entries_due_months",
  `CASE WHEN jsonb_typeof("due_months") = 'array'
        THEN jsonb_array_length("due_months") <= 12
         AND "due_months" <@ '[1,2,3,4,5,6,7,8,9,10,11,12]'::jsonb
        ELSE false END`,
)
@Check(
  "CHK_budget_entries_due_months_yearly",
  `"due_months" = '[]'::jsonb OR ("frequency" = 'annual' AND "link_kind" IS NULL AND NOT "one_off")`,
)
@Check(
  "CHK_budget_entries_one_off",
  `NOT "one_off" OR ("frequency" = 'annual' AND "link_kind" IS NULL AND "start_month" IS NOT NULL
   AND "end_month" IS NOT NULL AND "amount_changes" = '[]'::jsonb)`,
)
// Migration AddBudgetEntryPaymentDay1799030000000.
@Check("CHK_budget_entries_payment_day", `"payment_day" BETWEEN 1 AND 31`)
// One line per user per profile fact, partial over those two kinds only.
@Index("UQ_budget_entries_user_link_kind", ["userId", "linkKind"], {
  unique: true,
  where: `"link_kind" IN ('take_home', 'housing')`,
})
// One line per account. The (link_account_id, user_id) foreign key to accounts (id, user_id),
// ON DELETE SET NULL (link_account_id), lives in the migration only.
@Index("UQ_budget_entries_link_account", ["linkAccountId", "userId"], {
  unique: true,
  where: `"link_account_id" IS NOT NULL`,
})
@Entity("budget_entries")
export class BudgetEntry {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id" })
  userId: string;

  @Column({ type: "varchar" })
  category: string;

  @Column()
  name: string;

  @Column({
    type: "decimal",
    precision: 12,
    scale: 2,
    transformer: {
      to: (value: number) => value,
      from: (value: string | number) => (value !== null && value !== undefined ? Number(value) : 0),
    },
  })
  amount: number;

  @Column({ type: "varchar", default: "monthly" })
  frequency: "monthly" | "annual" | "weekly";

  @Column({ name: "is_income", default: false })
  isIncome: boolean;

  @Column({ name: "is_primary_income", default: false })
  isPrimaryIncome: boolean;

  @Column({ name: "is_essential", default: true })
  isEssential: boolean;

  @Column({ type: "varchar", nullable: true })
  notes: string | null;

  /** E34 C1: "sole" (default) or "joint", as on accounts. */
  @Column({ type: "varchar", default: "sole" })
  ownership: "sole" | "joint";

  /**
   * E34 C1: the user's percentage share (1-99) when joint; null when sole, and always null on a
   * line linked to take-home pay, a savings account or a debt (it takes its share from there).
   */
  @Column({ name: "share_percent", type: "smallint", nullable: true })
  sharePercent: number | null;

  /**
   * The saved fact this line is linked to ("take_home", "housing", "savings" or "debt"), or null.
   * Set when the person chooses "Use your take-home pay", "Use your saved rent" or "Link this line"
   * for a row. Its amount is then stored as 0 and never read: the profile or the account holds the
   * only stored value and the engine resolves the line.
   */
  @Column({ name: "link_kind", type: "varchar", length: 16, nullable: true })
  linkKind: "take_home" | "housing" | "savings" | "debt" | null;

  /**
   * The account a "savings" or "debt" line reads: its monthly saving or payment at the person's
   * share. Always one of the same user's accounts (the service checks it; a composite foreign key
   * enforces it). Set to null when that account is deleted: the line then reads "Not set".
   */
  @Column({ name: "link_account_id", type: "uuid", nullable: true })
  linkAccountId: string | null;

  /** The first and last calendar month the line counts, "YYYY-MM", both in full; null for no limit. */
  @Column({ name: "start_month", type: "varchar", length: 7, nullable: true })
  startMonth: string | null;

  @Column({ name: "end_month", type: "varchar", length: 7, nullable: true })
  endMonth: string | null;

  /**
   * New amounts from later months on, earliest first, in the line's own frequency. `amount` counts
   * until the first of them. Always empty on a linked line.
   */
  @Column({ name: "amount_changes", type: "jsonb", default: () => "'[]'" })
  amountChanges: Array<{ month: string; amount: number }>;

  @Column({ name: "due_months", type: "jsonb", default: () => "'[]'" })
  dueMonths: Array<number>;

  @Column({ name: "one_off", type: "boolean", default: false })
  oneOff: boolean;

  @Column({ name: "payment_day", type: "smallint", nullable: true })
  paymentDay: number | null;

  @Column({ name: "is_default", default: false })
  isDefault: boolean;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
