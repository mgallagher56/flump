import type { GoalOrderEntry } from "@flump/api-contract";
import type { PayBasis, PayFrequency } from "@flump/finance-engine";
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { numericTransformer } from "./numeric.transformer";

export const TAX_REGIONS = ["ENGLAND", "WALES", "SCOTLAND", "NORTHERN_IRELAND"] as const;
export type TaxRegion = (typeof TAX_REGIONS)[number];
export const STUDENT_LOAN_PLANS = ["PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"] as const;
export type StudentLoanPlan = (typeof STUDENT_LOAN_PLANS)[number];
export const HOUSING_STATUSES = [
  "renting",
  "mortgage",
  "own_outright",
  "living_with_family",
] as const;
export type HousingStatus = (typeof HOUSING_STATUSES)[number];

/** A Home chart as saved: a `HomeChart` in @flump/api-contract, which checks it on the way in. */
export interface SavedHomeChart {
  id: string;
  type: string;
  source: string;
  leftOut: Array<string>;
  months: number | null;
  view: string;
  width: string;
}

// AddTaxPotAccount1798474000000: the foreign key's delete lookup, when an account is deleted.
@Index("IDX_user_profiles_tax_pot_account", ["taxPotAccountId", "userId"], {
  where: '"tax_pot_account_id" IS NOT NULL',
})
@Entity("user_profiles")
export class UserProfile {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id", unique: true })
  userId: string;

  /**
   * Retired (decision 12): nothing reads or writes it, and it is not exported. Still mapped so the
   * schema matches the migrations while old instances run; the column and this field go a release
   * after its last reader, in the drop PR.
   */
  @Column({ name: "display_name", type: "varchar", nullable: true })
  displayName: string | null;

  @Column({ name: "first_name", type: "varchar", nullable: true })
  firstName: string | null;

  @Column({ name: "last_name", type: "varchar", nullable: true })
  lastName: string | null;

  @Column({ name: "avatar_url", type: "text", nullable: true })
  avatarUrl: string | null;

  @Column({ default: "GBP" })
  currency: string;

  @Column({ default: "GB" })
  country: string;

  @Column({ name: "employment_type", type: "varchar", nullable: true })
  employmentType: "employed" | "self-employed" | "other" | null;

  @Column({
    name: "annual_salary",
    type: "decimal",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  annualSalary: number | null;

  /** How often pay arrives (finance-engine PAY_FREQUENCIES). The salary stays a yearly figure. */
  @Column({ name: "pay_frequency", type: "varchar", default: "monthly" })
  payFrequency: PayFrequency;

  /**
   * "hourly": `annualSalary` is worked out from `hourlyRate` and `usualHoursAWeek` on every write
   * (finance-engine `salaryFromHourlyAnswers`), never typed.
   */
  @Column({ name: "pay_basis", type: "varchar", default: "salary" })
  payBasis: PayBasis;

  @Column({
    name: "hourly_rate",
    type: "decimal",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  hourlyRate: number | null;

  @Column({
    name: "usual_hours_a_week",
    type: "decimal",
    precision: 5,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  usualHoursAWeek: number | null;

  /**
   * The average hours a week from the hours log (`pay_hours`), worked out by finance-engine
   * `averageLoggedHoursAWeek` whenever a log row is added or removed; null with no log. Hourly
   * pay uses it over `usualHoursAWeek`. Derived, never typed.
   */
  @Column({
    name: "logged_hours_a_week",
    type: "decimal",
    precision: 5,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  loggedHoursAWeek: number | null;

  /**
   * Pay before tax for one pay day, when the person typed it that way; null for a yearly salary or
   * hourly pay. While set, `annualSalary` is this times the pay days a year for `payFrequency`
   * (finance-engine `annualFromPayDay`), worked out on every write that sends it.
   */
  @Column({
    name: "pay_day_amount",
    type: "decimal",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  payDayAmount: number | null;

  @Column({
    name: "monthly_take_home",
    type: "decimal",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  monthlyTakeHome: number | null;

  /**
   * Retired (decision 12): nothing reads it and it is not exported; the reset still sets it back to
   * false. Mapped until the drop PR, a release after its last reader, like `displayName`.
   */
  @Column({ name: "has_second_income", default: false })
  hasSecondIncome: boolean;

  @Column({
    name: "second_income_monthly",
    type: "decimal",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  secondIncomeMonthly: number | null;

  @Column({ name: "has_rental_income", default: false })
  hasRentalIncome: boolean;

  @Column({
    name: "rental_income_monthly",
    type: "decimal",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  rentalIncomeMonthly: number | null;

  @Column({ name: "has_mortgage", default: false })
  hasMortgage: boolean;

  @Column({
    name: "mortgage_type",
    type: "varchar",
    default: "repayment",
  })
  mortgageType: "repayment" | "interest-only";

  @Column({
    name: "property_ownership_share",
    type: "decimal",
    precision: 5,
    scale: 2,
    default: 100.0,
    transformer: numericTransformer,
  })
  propertyOwnershipShare: number;

  @Column({
    name: "pension_percent",
    type: "decimal",
    // Four places so a rate worked out from pounds a month round-trips to the penny.
    precision: 7,
    scale: 4,
    // Null until the person answers (owner decision 3, slice 6): no stand-in 5%.
    nullable: true,
    transformer: numericTransformer,
  })
  pensionPercent: number | null;

  @Column({
    name: "pension_employer_percent",
    type: "decimal",
    // Four places so a rate worked out from pounds a month round-trips to the penny.
    precision: 7,
    scale: 4,
    // Null until the person answers (owner decision 3, slice 6): no stand-in 3%.
    nullable: true,
    transformer: numericTransformer,
  })
  pensionEmployerPercent: number | null;

  @Column({
    name: "is_salary_sacrifice",
    type: "boolean",
    // Null until the person answers (owner decision 3, slice 6).
    nullable: true,
  })
  isSalarySacrifice: boolean | null;

  /** Net worth choice: count Property values and Mortgage balances (equity). */
  @Column({
    name: "net_worth_counts_property",
    default: true,
  })
  netWorthCountsProperty: boolean;

  /** Net worth choice: count student loans as a debt (default off, owner decision D-5-B). */
  @Column({
    name: "net_worth_counts_student_loan",
    default: false,
  })
  netWorthCountsStudentLoan: boolean;

  /** Net worth choice: count pension accounts as an asset (default off, owner 19 Dec 2026). */
  @Column({
    name: "net_worth_counts_pension",
    default: false,
  })
  netWorthCountsPension: boolean;

  /**
   * Breathing room choice (owner, 20 Dec 2026): the accounts it does not draw on, by account id.
   * Null = never chosen: every current, savings and investment account is drawn on.
   */
  @Column({
    name: "breathing_room_excluded_account_ids",
    type: "text",
    array: true,
    nullable: true,
  })
  breathingRoomExcludedAccountIds: Array<string> | null;

  /**
   * Breathing room choice (owner, 20 Dec 2026): the budget income lines that keep coming in, by
   * row id (a linked line's made-up id included). Null = never chosen: no income is kept.
   */
  @Column({ name: "breathing_room_kept_income_ids", type: "text", array: true, nullable: true })
  breathingRoomKeptIncomeIds: Array<string> | null;

  /**
   * The person's own Breathing room target (owner, 22 Dec 2026): how many months of essentials they
   * want their savings to cover, 1 to MAX_BREATHING_ROOM_TARGET_MONTHS. Null = none set. It changes
   * no figure, and the AI tools never read it.
   */
  @Column({ name: "breathing_room_target_months", type: "smallint", nullable: true })
  breathingRoomTargetMonths: number | null;

  /** Preference: show sole/joint ownership and share controls across accounts, debts and budget. */
  @Column({
    name: "partner_mode",
    default: false,
  })
  partnerMode: boolean;

  @Column({
    name: "is_salary_sacrifice_employer_ni",
    default: false,
  })
  isSalarySacrificeEmployerNi: boolean;

  @Column({ name: "setup_checklist_completed_steps", type: "simple-array", default: "" })
  setupChecklistCompletedSteps: Array<string>;

  /** The person closed the setup checklist on the Dashboard (decision 13); a reset clears it. */
  @Column({ name: "setup_checklist_dismissed", type: "boolean", default: false })
  setupChecklistDismissed: boolean;

  @Column({ name: "custom_budget_categories", type: "simple-array", nullable: true })
  customBudgetCategories: Array<string> | null;

  @Column({ name: "enabled_pages", type: "simple-array", nullable: true })
  enabledPages: Array<string> | null;

  @Column({ name: "dashboard_widgets", type: "simple-array", nullable: true })
  dashboardWidgets: Array<string> | null;

  @Column({ name: "dashboard_widget_order", type: "simple-array", nullable: true })
  dashboardWidgetOrder: Array<string> | null;

  @Column({ name: "has_reset_financial_data", default: false })
  hasResetFinancialData: boolean;

  @Column({ name: "onboarding_completed", default: false })
  onboardingCompleted: boolean;

  // E23 D06/D07 profile facts. Nullable with no default: null means "not set" (section 3.4).
  /** One of TAX_REGIONS. England, Wales and NI share income-tax bands; Scotland does not. */
  @Column({ name: "tax_region", type: "varchar", nullable: true })
  taxRegion: TaxRegion | null;

  /** E23 D-3-B: birth year, not a date of birth or a stored age. */
  @Column({ name: "birth_year", type: "smallint", nullable: true })
  birthYear: number | null;

  /** Empty array = the user said "no student loan"; null = not answered. */
  @Column({ name: "student_loan_plans", type: "simple-array", nullable: true })
  studentLoanPlans: Array<StudentLoanPlan> | null;

  @Column({ name: "housing_status", type: "varchar", nullable: true })
  housingStatus: HousingStatus | null;

  @Column({
    name: "monthly_housing_cost",
    type: "decimal",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  monthlyHousingCost: number | null;

  @Column({
    name: "monthly_other_outgoings",
    type: "decimal",
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  monthlyOtherOutgoings: number | null;

  /**
   * UX Batch E: the day of the month (1 to 31) the monthly check-in falls on. Null = not chosen,
   * which behaves as the 1st. Days past a month's end fall on its last day (finance-engine).
   */
  @Column({ name: "check_in_day", type: "smallint", nullable: true })
  checkInDay: number | null;

  /**
   * How many children the person gets Child Benefit for (UK), 1 to MAX_CHILD_BENEFIT_CHILDREN, for
   * the Income page's Child Benefit section. Null = not saved. A number only: no names, no ages
   * (owner, 22 Dec 2026). Never read by the AI tools, the household or its other member.
   */
  @Column({ name: "child_benefit_children", type: "smallint", nullable: true })
  childBenefitChildren: number | null;

  /**
   * The account the person keeps for their Self Assessment bill (UK), for the tax pot card on the
   * Self Assessment page. Null = not chosen. The database refuses another person's account and
   * clears it when the account is deleted (AddTaxPotAccount1798474000000). Never read by the AI
   * tools or the household.
   */
  @Column({ name: "tax_pot_account_id", type: "uuid", nullable: true })
  taxPotAccountId: string | null;

  /**
   * Whether the tax pot includes payments on account (owner, 24 Dec 2026), off by default. Never
   * read by the AI tools or the household.
   */
  @Column({ name: "tax_pot_payments_on_account", default: false })
  taxPotPaymentsOnAccount: boolean;

  /**
   * Phone bottom bar (owner, 9 Dec 2026): the three middle tabs the person picked, as page keys
   * from PHONE_TAB_KEYS (@flump/api-contract). Null = not chosen, which shows DEFAULT_PHONE_TABS.
   * A preference, shared by the web phone bar and the mobile app.
   */
  @Column({ name: "phone_tabs", type: "text", array: true, nullable: true })
  phoneTabs: Array<string> | null;

  /**
   * Phone quick actions (Marc, 10 Dec 2026): the actions the person picked for the plus button
   * menu, in order, as keys from QUICK_ACTION_KEYS (@flump/api-contract). Null = not chosen, which
   * shows DEFAULT_QUICK_ACTIONS; an empty array shows none. Shared by the web phone menu and the app.
   */
  @Column({ name: "quick_actions", type: "text", array: true, nullable: true })
  quickActions: Array<string> | null;

  /**
   * The intro for new users (Marc, 16 Dec 2026): the intros the person has seen, as keys from
   * INTRO_KEYS (@flump/api-contract): `tour` and one per optional section. App state shared by
   * web and phone so each intro shows once.
   */
  @Column({ name: "intros_seen", type: "text", array: true, default: () => "'{}'" })
  introsSeen: Array<string>;

  /**
   * "Your year" (owner, 22 Dec 2026): the parts of the page the person hid, as keys from
   * YOUR_YEAR_PARTS (@flump/api-contract). Null = none hidden. Shared by web and phone.
   */
  @Column({ name: "your_year_hidden", type: "text", array: true, nullable: true })
  yourYearHidden: Array<string> | null;

  @Column({ name: "year_start_month", type: "smallint", nullable: true })
  yearStartMonth: number | null;

  @Column({ name: "goal_order", type: "jsonb", nullable: true })
  goalOrder: Array<GoalOrderEntry> | null;

  /**
   * The free charts that show on Home, in order: keys from DEFAULT_HOME_CHARTS
   * (@flump/api-contract). Null = every default chart, empty = none. Shared by web and phone.
   */
  @Column({ name: "home_default_charts", type: "text", array: true, nullable: true })
  homeDefaultCharts: Array<string> | null;

  /**
   * The person's own Home charts, in order, each a `HomeChart` (@flump/api-contract): what kind it is
   * and what it counts, never an amount or a name. Null = none chosen. Kept, and not shown, when
   * Flump Plus ends.
   */
  @Column({ name: "home_charts", type: "jsonb", nullable: true })
  homeCharts: Array<SavedHomeChart> | null;

  /** Clear view, plain lists on one page, in place of Home. Shared by web and phone. */
  @Column({ name: "clear_view", default: false })
  clearView: boolean;

  /**
   * Last authenticated request, at day precision (BE-06, ruling D4: accounts inactive for 24 months
   * are due for erasure). Written by LastActiveInterceptor; new rows start at now().
   */
  @Index("IDX_user_profiles_last_active_at")
  @Column({ name: "last_active_at", type: "timestamptz", default: () => "now()" })
  lastActiveAt: Date;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
