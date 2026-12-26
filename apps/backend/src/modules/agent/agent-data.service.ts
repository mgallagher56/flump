import { IsoDate } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import {
  breathingRoomChoicesFromProfile,
  budgetEntryFromRow,
  isLifetimeIsa,
  netWorthBasisFromProfile,
  profileFactsFromProfile,
  userProfileToSavedBaseline,
  workplacePensionFromProfile,
  apiPayFrequency,
  payFrequencyOrMonthly,
} from "@flump/finance-engine";
import type {
  NetWorthBasis,
  ProfileFacts,
  RawAccount,
  RetirementSavedPlanInput,
} from "@flump/finance-engine";
import {
  calculateInvoiceTotals,
  DEFAULT_INVOICE_PREFIX,
  isSequenceInvoiceNumber,
} from "@flump/finance-engine/invoicing";
import { DEFAULT_CURRENCY } from "@flump/format";
import {
  MAX_BALANCE_ROWS,
  MAX_BUDGET_ENTRY_ROWS,
  MAX_CHECK_IN_ROWS,
  MAX_INVOICE_ROWS,
  MAX_PAY_HOURS_ROWS,
  MAX_SAVINGS_GOAL_ROWS,
  MAX_WORK_LOG_ROWS,
  monthLabel,
  parseMonth,
} from "@flump/mcp";
import type {
  AccountCoverage,
  AccountSnapshotRow,
  McpBalancePage,
  McpFinancialData,
  McpBudgetEntryPage,
  McpBusiness,
  McpCheckIn,
  McpInvoice,
  McpInvoicePage,
  McpEditableDetails,
  McpPayHoursPage,
  McpSavingsGoal,
  McpTaxRecord,
  McpUserDataProvider,
  McpWorkLogPage,
  McpPayHistoryEntry,
  McpYearPlanChoices,
  MonthRange,
} from "@flump/mcp";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Between, Brackets, In, IsNull, LessThanOrEqual, MoreThanOrEqual, Not } from "typeorm";
import type { FindOptionsSelect, FindOptionsWhere, Repository } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import { personCurrency } from "../../common/person-currency";
import { AccountDetail } from "../../entities/account-detail.entity";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { Business } from "../../entities/business.entity";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { Transaction } from "../../entities/transaction.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { FeatureStatesService } from "../../features/feature-states.service";
import { goalOrderNames } from "../profile/goal-order-names";
import { listPayHistoryIn } from "../profile/pay-history-writes";
import { UserProfileService } from "../profile/user-profile.service";
import { defaultPlanFields } from "../retirement/retirement-plan-writes";
import { savedPlanInputFromRow } from "../retirement/retirement.service";
import { businessForAgent } from "./business-for-agent";
import { FinancialPictureService, wireProfile } from "./financial-picture.service";

/** The saved birth year as a whole positive number, or null when none is saved. */
const birthYearOf = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : Number(value);
  return value !== null && value !== undefined && Number.isInteger(n) && n > 0 ? n : null;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Account columns the MCP query tools need. No connection or external ids. */
const ACCOUNT_COLUMNS = {
  id: true,
  name: true,
  type: true,
  childMoney: true,
  heldBefore: true,
  balance: true,
  interestRate: true,
  monthlyContribution: true,
  termMonths: true,
  fixedRateEndDate: true,
  currency: true,
  isCurrent: true,
  closedOn: true,
  ownership: true,
  sharePercent: true,
  repaymentType: true,
  promoZeroPercentUntil: true,
  createdAt: true,
} as const satisfies FindOptionsSelect<Account>;

/** Savings goal columns list_savings_goals needs. */
const SAVINGS_GOAL_COLUMNS = {
  id: true,
  accountId: true,
  targetAmount: true,
  targetDate: true,
  label: true,
  updatedAt: true,
} as const satisfies FindOptionsSelect<AccountGoal>;

/** The savings goals the service reads. */
type AccountGoalReads = Pick<Repository<AccountGoal>, "find">;

/**
 * Profile columns get_profile_and_plan reads: the financial details stage_changes edits and the
 * version. Never a name, the email, the picture or a preference.
 */
const PROFILE_DETAIL_COLUMNS = {
  id: true,
  birthYear: true,
  employmentType: true,
  annualSalary: true,
  payFrequency: true,
  payBasis: true,
  hourlyRate: true,
  usualHoursAWeek: true,
  loggedHoursAWeek: true,
  payDayAmount: true,
  monthlyTakeHome: true,
  secondIncomeMonthly: true,
  hasRentalIncome: true,
  rentalIncomeMonthly: true,
  pensionPercent: true,
  pensionEmployerPercent: true,
  isSalarySacrifice: true,
  isSalarySacrificeEmployerNi: true,
  taxRegion: true,
  studentLoanPlans: true,
  housingStatus: true,
  monthlyHousingCost: true,
  hasMortgage: true,
  propertyOwnershipShare: true,
  monthlyOtherOutgoings: true,
  taxPotAccountId: true,
  taxPotPaymentsOnAccount: true,
  breathingRoomTargetMonths: true,
  goalOrder: true,
  updatedAt: true,
} as const satisfies FindOptionsSelect<UserProfile>;

/** The profile the service reads for get_profile_and_plan. */
type UserProfileReads = Pick<Repository<UserProfile>, "findOne" | "manager">;

/** The default plan a user has before saving one, as a row the plan mapper reads. */
const defaultPlanRow = (userId: string): RetirementPlan =>
  Object.assign(new RetirementPlan(), { userId, ...defaultPlanFields() });

const numberOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

const RawBalanceRow = z.object({
  id: z.union([z.number(), z.string()]),
  accountId: z.string(),
  year: z.union([z.number(), z.string()]),
  month: z.union([z.number(), z.string()]),
  value: z.union([z.number(), z.string()]),
  source: z.string(),
  updatedAt: z.union([z.date(), z.string()]),
  total: z.union([z.number(), z.string()]),
});

/** TAX_RECORD_COLUMNS minus notes, for the query builder. Never a receipt column. */
const MCP_TAX_RECORD_SELECT = [
  "t.id",
  "t.type",
  "t.source",
  "t.category",
  "t.name",
  "t.amount",
  "t.frequency",
  "t.date",
  "t.endDate",
  "t.accountId",
  "t.updatedAt",
];

/** A real calendar day as YYYY-MM-DD (2026-02-30 is not one). */
const isIsoDate = (value: string): boolean => IsoDate.safeParse(value).success;
/** Gap runs returned per account; the tool lists fewer and flags truncation. */
const MAX_GAP_ROWS = 50;

/** A number column that may come back as text (numeric, or a driver without int parsing). */
const NumberOrText = z.union([z.number(), z.string()]);

const RawSnapshotRow = z.object({
  accountId: z.string(),
  year: NumberOrText,
  month: NumberOrText,
  value: NumberOrText,
  source: z.string(),
});

const RawCoverageRow = z.object({
  accountId: z.string(),
  first: NumberOrText,
  last: NumberOrText,
  recorded: NumberOrText,
  sources: z.union([z.array(z.string()), z.string()]).nullable(),
});

const RawGapRow = z.object({
  accountId: z.string(),
  from: NumberOrText,
  to: NumberOrText,
});

/** node-postgres returns varchar[] as an array; accept the "{a,b}" text form too. */
function parsePgArray(value: Array<string> | string | null | undefined): Array<string> {
  if (Array.isArray(value)) {
    return value.map(String);
  }
  if (typeof value !== "string") {
    return [];
  }
  return value
    .replaceAll(/^\{|\}$/g, "")
    .split(",")
    .map((v) => v.replaceAll(/^"|"$/g, ""))
    .filter((v) => v.length > 0);
}

/**
 * Rows of the caller's own accounts only: filtered on `account_details.user_id` and joined to
 * `accounts` on (id, user_id), so a row of a deleted or foreign account never comes back.
 * `$1` is the user id; `extra` is appended to the WHERE clause. The planner drives from
 * `account_details` through IDX_account_details_user_account_year_month (user_id first, then each
 * account's months in order) and hash-joins the user's accounts (both ids are uuid since
 * AccountIdForeignKeys1794358200000).
 */
const ownedDetails = (extra = "") => `FROM "account_details" d
  JOIN "accounts" a ON a."id" = d."account_id" AND a."user_id" = $1
  WHERE d."user_id" = $1${extra}`;

const MONTH_INDEX = `(d."year" * 12 + d."month" - 1)`;

const PayHoursRow = z.object({
  id: z.string(),
  periodStart: z.string(),
  periodEnd: z.string(),
  hours: z.union([z.string(), z.number()]),
  updatedAt: z.union([z.string(), z.date()]),
  total: z.union([z.string(), z.number()]),
});

const LoggedHoursRow = z.object({ logged: z.union([z.string(), z.number()]).nullable() });

const CheckInRow = z.object({
  month: z.string(),
  completedAt: z.union([z.string(), z.date()]).nullable(),
  accounts: z.union([z.string(), z.number()]),
});

/** The tax records the service reads, through a query builder. */
type TaxRecordQueries = Pick<Repository<TaxRecord>, "createQueryBuilder">;

/** The transactions the service reads. */
type TransactionReads = Pick<Repository<Transaction>, "find">;

/** The accounts the service reads. */
type AccountReads = Pick<Repository<Account>, "find">;

/** The account details the service reads, in raw SQL. */
type AccountDetailQueries = Pick<Repository<AccountDetail>, "query">;

/** The retirement plan the service reads. */
type RetirementPlanReads = Pick<Repository<RetirementPlan>, "findOne">;

/** The work log the service reads. */
type WorkLogReads = Pick<Repository<WorkLogEntry>, "findAndCount" | "find">;

/** The invoices the service reads. */
type InvoiceReads = Pick<Repository<Invoice>, "findAndCount">;

/** The invoicing settings the service reads (their version only). */
type InvoicingSettingsReads = Pick<Repository<InvoicingSettings>, "findOne">;

/** Invoice columns the MCP list tool needs. Never the client's email or address, or the notes. */
const INVOICE_COLUMNS = {
  id: true,
  invoiceNumber: true,
  status: true,
  clientName: true,
  issueDate: true,
  dueDate: true,
  paidDate: true,
  taxRecordId: true,
  subtotal: true,
  vatRatePct: true,
  vatAmount: true,
  total: true,
  voidedEntryIds: true,
  updatedAt: true,
} as const satisfies FindOptionsSelect<Invoice>;

/** The budget entries the service reads. */
type BudgetEntryReads = Pick<Repository<BudgetEntry>, "findAndCount" | "find">;

/** Budget entry columns the MCP list tool needs. Never the notes. */
const BUDGET_ENTRY_COLUMNS = {
  id: true,
  category: true,
  name: true,
  amount: true,
  frequency: true,
  isIncome: true,
  isEssential: true,
  ownership: true,
  sharePercent: true,
  linkKind: true,
  linkAccountId: true,
  startMonth: true,
  endMonth: true,
  amountChanges: true,
  dueMonths: true,
  oneOff: true,
  paymentDay: true,
  updatedAt: true,
} as const satisfies FindOptionsSelect<BudgetEntry>;

/** Work log columns the MCP list tool needs. Never the notes; the tool returns the client name only with personal details on. */
const WORK_LOG_COLUMNS = {
  id: true,
  date: true,
  description: true,
  clientName: true,
  hoursWorked: true,
  hourlyRate: true,
  amount: true,
  invoiceId: true,
  updatedAt: true,
} as const satisfies FindOptionsSelect<WorkLogEntry>;

/** Read-only user data for the MCP handler and the context pack. */
@Injectable()
export class AgentDataService implements McpUserDataProvider {
  constructor(
    @InjectRepository(TaxRecord)
    private readonly taxRecordRepository: TaxRecordQueries,
    @InjectRepository(Transaction)
    private readonly transactionRepository: TransactionReads,
    private readonly userProfileService: UserProfileService,
    @InjectRepository(Account)
    private readonly accountRepository: AccountReads,
    @InjectRepository(AccountDetail)
    private readonly accountDetailRepository: AccountDetailQueries,
    @InjectRepository(RetirementPlan)
    private readonly retirementPlanRepository: RetirementPlanReads,
    private readonly financialPicture: FinancialPictureService,
    @InjectRepository(WorkLogEntry)
    private readonly workLogRepository: WorkLogReads,
    @InjectRepository(BudgetEntry)
    private readonly budgetEntryRepository: BudgetEntryReads,
    @InjectRepository(Invoice)
    private readonly invoiceRepository: InvoiceReads,
    @InjectRepository(InvoicingSettings)
    private readonly invoicingSettingsRepository: InvoicingSettingsReads,
    @InjectRepository(AccountGoal)
    private readonly accountGoalRepository: AccountGoalReads,
    @InjectRepository(UserProfile)
    private readonly userProfileRepository: UserProfileReads,
    private readonly features: FeatureStatesService,
    @InjectRepository(Business)
    private readonly businessRepository: Pick<Repository<Business>, "manager">,
  ) {}

  // --- Ranged reads for the MCP query tools (E17 re-plan PR B) ---------------------------------
  // Each one filters by the caller's user id in SQL; none loads the whole history to filter here.

  getAccounts(userId: string): Promise<Array<RawAccount>> {
    return this.readAccounts({ userId, closedOn: IsNull() });
  }

  getClosedAccounts(userId: string): Promise<Array<RawAccount>> {
    return this.readAccounts({ userId, closedOn: Not(IsNull()) });
  }

  private async readAccounts(
    where: FindOptionsWhere<Account> & { userId: string },
  ): Promise<Array<RawAccount>> {
    const accounts = await this.accountRepository.find({
      where,
      select: ACCOUNT_COLUMNS,
      order: { createdAt: "ASC" },
    });
    return accounts.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      // A child's money is in none of the person's totals.
      childMoney: a.childMoney === true,
      heldBefore: a.heldBefore === true,
      balance: Number(a.balance),
      interestRate: a.interestRate == null ? null : Number(a.interestRate),
      monthlyContribution: a.monthlyContribution == null ? null : Number(a.monthlyContribution),
      termMonths: a.termMonths,
      fixedRateEndDate: a.fixedRateEndDate,
      currency: a.currency,
      isCurrent: a.isCurrent !== false,
      closedOn: a.closedOn ?? null,
      // E34: a joint account counts at the user's share in every MCP figure.
      ownership: a.ownership,
      sharePercent: a.sharePercent,
      // How a mortgage is repaid (housing cost) and when a 0% deal ends (debt payoff), as the
      // web reads them (system audit leftovers, items 3 and 6).
      repaymentType: a.repaymentType ?? null,
      promoZeroPercentUntil: a.promoZeroPercentUntil ?? null,
    }));
  }

  async getBalances(
    userId: string,
    range: MonthRange & { accountIds?: ReadonlyArray<string>; limit: number },
  ): Promise<McpBalancePage> {
    const from = parseMonth(range.from);
    const to = parseMonth(range.to);
    if (from === null || to === null || from > to) {
      return { balances: [], total: 0 };
    }
    const params: Array<unknown> = [userId, from, to];
    let accounts = "";
    if (range.accountIds) {
      const ids = [...new Set(range.accountIds.filter((id) => UUID_PATTERN.test(id)))].map((id) =>
        id.toLowerCase(),
      );
      if (ids.length === 0) {
        return { balances: [], total: 0 };
      }
      params.push(ids);
      accounts = ' AND d."account_id" = ANY($5::uuid[])';
    }
    params.splice(3, 0, Math.min(Math.max(Math.trunc(range.limit) || 1, 1), MAX_BALANCE_ROWS));
    // Bounded in SQL, with a count of every match (same user filter) so the total stays honest.
    const rows = parseRows(
      "agent.balances",
      RawBalanceRow,
      await this.accountDetailRepository.query(
        `SELECT d."id", d."account_id" AS "accountId", d."year", d."month", d."value", d."source",
                d."updated_at" AS "updatedAt", COUNT(*) OVER () AS "total"
           ${ownedDetails(`${accounts} AND a."closed_on" IS NULL AND ${MONTH_INDEX} BETWEEN $2 AND $3`)}
          ORDER BY d."year", d."month", d."account_id"
          LIMIT $4`,
        params,
      ),
    );
    return {
      balances: rows.map((r) => ({
        id: String(r.id),
        accountId: String(r.accountId),
        year: Number(r.year),
        month: Number(r.month),
        value: Number(r.value),
        source: r.source,
        updatedAt: new Date(r.updatedAt).toISOString(),
      })),
      total: rows.length === 0 ? 0 : Number(rows[0]?.total),
    };
  }

  async getSavingsGoals(userId: string): Promise<Array<McpSavingsGoal>> {
    const goals = await this.accountGoalRepository.find({
      where: { userId },
      select: SAVINGS_GOAL_COLUMNS,
      order: { createdAt: "ASC", id: "ASC" },
      take: MAX_SAVINGS_GOAL_ROWS,
    });
    return goals.map((g) => ({
      id: g.id,
      accountId: g.accountId,
      targetAmount: g.targetAmount == null ? null : Number(g.targetAmount),
      targetDate: g.targetDate ?? null,
      label: g.label ?? null,
      updatedAt: g.updatedAt.toISOString(),
    }));
  }

  async getPayHours(
    userId: string,
    range: { fromDate: string; toDate: string; limit: number },
  ): Promise<McpPayHoursPage> {
    // Raw SQL over the user's own rows only; stretches that share a day with the range.
    const limit = Math.max(0, Math.min(range.limit, MAX_PAY_HOURS_ROWS));
    const rows = parseRows(
      "agent.pay-hours",
      PayHoursRow,
      await this.accountDetailRepository.query(
        `SELECT h."id", to_char(h."period_start", 'YYYY-MM-DD') AS "periodStart",
                to_char(h."period_end", 'YYYY-MM-DD') AS "periodEnd", h."hours",
                h."updated_at" AS "updatedAt", COUNT(*) OVER () AS "total"
           FROM "pay_hours" h
          WHERE h."user_id" = $1 AND h."period_start" <= $3::date AND h."period_end" >= $2::date
          ORDER BY h."period_start", h."id"
          LIMIT $4`,
        [userId, range.fromDate, range.toDate, limit],
      ),
    );
    const [profile] = parseRows(
      "agent.pay-hours-average",
      LoggedHoursRow,
      await this.accountDetailRepository.query(
        `SELECT "logged_hours_a_week" AS "logged" FROM "user_profiles" WHERE "user_id" = $1`,
        [userId],
      ),
    );
    return {
      entries: rows.map((r) => ({
        id: String(r.id),
        periodStart: r.periodStart,
        periodEnd: r.periodEnd,
        hours: Number(r.hours),
        updatedAt: new Date(r.updatedAt).toISOString(),
      })),
      total: rows.length === 0 ? 0 : Number(rows[0]?.total),
      loggedHoursAWeek:
        profile?.logged === null || profile?.logged === undefined ? null : Number(profile.logged),
    };
  }

  getBusiness(
    userId: string,
    options: { fromDate?: string; toDate?: string; limit: number },
  ): Promise<McpBusiness | null> {
    return businessForAgent(this.businessRepository.manager, userId, options);
  }

  async getCheckIns(userId: string, options: { limit: number }): Promise<Array<McpCheckIn>> {
    // The month, when it was finished, and how many of the user's own accounts hold a month-end
    // balance for that month. Never any text.
    const limit = Math.max(0, Math.min(options.limit, MAX_CHECK_IN_ROWS));
    const rows = parseRows(
      "agent.check-ins",
      CheckInRow,
      await this.accountDetailRepository.query(
        `SELECT c."month", c."completed_at" AS "completedAt",
                (SELECT COUNT(DISTINCT d."account_id")
                   ${ownedDetails(
                     ` AND d."year" = CAST(split_part(c."month", '-', 1) AS integer)
                       AND d."month" = CAST(split_part(c."month", '-', 2) AS integer)`,
                   )}) AS "accounts"
           FROM "snapshot_checkins" c
          WHERE c."user_id" = $1
          ORDER BY c."month" DESC
          LIMIT $2`,
        [userId, limit],
      ),
    );
    return rows.map((r) => ({
      month: r.month,
      completedAt: r.completedAt === null ? null : new Date(r.completedAt).toISOString(),
      accountsWithBalance: Number(r.accounts),
    }));
  }

  async getCheckInDay(userId: string): Promise<number | null> {
    const profile = await this.userProfileRepository.findOne({
      where: { userId },
      select: { userId: true, checkInDay: true },
    });
    return profile?.checkInDay ?? null;
  }

  async getPayHistory(userId: string): Promise<ReadonlyArray<McpPayHistoryEntry>> {
    const { entries } = await this.userProfileRepository.manager.transaction((em) =>
      listPayHistoryIn(em, userId),
    );
    return entries;
  }

  async getYearPlanChoices(userId: string): Promise<McpYearPlanChoices> {
    const [profile, moneyInOut] = await Promise.all([
      this.userProfileRepository.findOne({
        where: { userId },
        select: { userId: true, yearStartMonth: true },
      }),
      this.features.isEnabled("moneyInOut", userId),
    ]);
    return { startMonth: profile?.yearStartMonth ?? null, moneyInOut };
  }

  async getEditableDetails(userId: string): Promise<McpEditableDetails> {
    // Read only: no row means no profile yet (null) and no saved plan (the default plan, with no
    // version), never a created one.
    const [profile, planRow] = await Promise.all([
      this.userProfileRepository.findOne({ where: { userId }, select: PROFILE_DETAIL_COLUMNS }),
      this.retirementPlanRepository.findOne({ where: { userId } }),
    ]);
    const plan = planRow ?? defaultPlanRow(userId);
    const rates = plan.growthRates ?? defaultPlanFields().growthRates;
    // The ids the plan names that are still the user's own: a deleted account or budget line is
    // left out, so every id the tool gives names a record the list tools give too.
    const lineSettings = plan.target?.kind === "budget" ? plan.target.lineSettings : null;
    const excluded = Array.isArray(plan.excludedAccountIds) ? plan.excludedAccountIds : [];
    const [ownedAccounts, ownedLines] = await Promise.all([
      this.ownedIds(this.accountRepository, userId, excluded),
      this.ownedIds(
        this.budgetEntryRepository,
        userId,
        (lineSettings ?? []).map((l) => l.budgetEntryId),
      ),
    ]);
    return {
      profile: profile
        ? {
            birthYear: profile.birthYear ?? null,
            employmentType: profile.employmentType ?? null,
            annualSalary: numberOrNull(profile.annualSalary),
            ...apiPayFrequency(payFrequencyOrMonthly(profile.payFrequency)),
            payBasis: profile.payBasis ?? "salary",
            hourlyRate: numberOrNull(profile.hourlyRate),
            usualHoursAWeek: numberOrNull(profile.usualHoursAWeek),
            loggedHoursAWeek: numberOrNull(profile.loggedHoursAWeek),
            payDayAmount: numberOrNull(profile.payDayAmount),
            monthlyTakeHome: numberOrNull(profile.monthlyTakeHome),
            secondIncomeMonthly: numberOrNull(profile.secondIncomeMonthly),
            hasRentalIncome: Boolean(profile.hasRentalIncome),
            rentalIncomeMonthly: numberOrNull(profile.rentalIncomeMonthly),
            pensionPercent: numberOrNull(profile.pensionPercent),
            pensionEmployerPercent: numberOrNull(profile.pensionEmployerPercent),
            isSalarySacrifice: profile.isSalarySacrifice ?? null,
            isSalarySacrificeEmployerNi: Boolean(profile.isSalarySacrificeEmployerNi),
            taxRegion: profile.taxRegion ?? null,
            studentLoanPlans: profile.studentLoanPlans ? [...profile.studentLoanPlans] : null,
            housingStatus: profile.housingStatus ?? null,
            monthlyHousingCost: numberOrNull(profile.monthlyHousingCost),
            hasMortgage: Boolean(profile.hasMortgage),
            propertyOwnershipShare: numberOrNull(profile.propertyOwnershipShare) ?? 100,
            monthlyOtherOutgoings: numberOrNull(profile.monthlyOtherOutgoings),
            ...(await this.profileChoicesWhileOn(userId, profile)),
            updatedAt: profile.updatedAt.toISOString(),
          }
        : null,
      retirementPlan: {
        retirementAge: plan.retirementAge ?? null,
        planToAge: plan.planToAge ?? null,
        targetYearlyGbp: plan.target?.kind === "typed" ? plan.target.yearlyAmount : null,
        targetFromBudget: plan.target?.kind === "budget",
        targetBudgetLines: lineSettings
          ? lineSettings
              .filter((line) => ownedLines.has(line.budgetEntryId))
              .map((line) =>
                typeof line.status === "object"
                  ? {
                      budgetEntryId: line.budgetEntryId,
                      status: "changes" as const,
                      monthlyAmount: Number(line.status.monthlyAmount),
                    }
                  : { budgetEntryId: line.budgetEntryId, status: line.status },
              )
          : null,
        excludedAccountIds: excluded.filter((id) => ownedAccounts.has(id)),
        statePensionAge: plan.statePensionAge ?? null,
        statePensionAnnualForecastGbp: numberOrNull(plan.statePensionAnnualForecastGbp),
        statePensionQualifyingYears: plan.statePensionQualifyingYears ?? null,
        growthRates: {
          lower: Number(rates.lower),
          middle: Number(rates.middle),
          higher: Number(rates.higher),
        },
        inflationRate: Number(plan.inflationRate ?? 0.02),
        ...(await this.planListsWhileOn(userId, plan)),
        updatedAt: planRow ? planRow.updatedAt.toISOString() : null,
      },
    };
  }

  /** Which of these ids name the user's own records of one kind (an id from no row is left out). */
  private async ownedIds(
    repository: Pick<Repository<{ id: string; userId: string }>, "find">,
    userId: string,
    ids: ReadonlyArray<string>,
  ): Promise<Set<string>> {
    const unique = [...new Set(ids.map(String))].filter((id) => UUID_PATTERN.test(id));
    if (unique.length === 0) {
      return new Set();
    }
    const rows = await repository.find({
      where: { userId, id: In(unique) },
      select: { id: true },
    });
    return new Set(rows.map((row) => row.id));
  }

  async getProfileFacts(userId: string): Promise<ProfileFacts> {
    return profileFactsFromProfile(wireProfile(await this.userProfileService.getProfile(userId)));
  }

  async getNetWorthBasis(userId: string): Promise<NetWorthBasis> {
    return netWorthBasisFromProfile(await this.userProfileService.getProfile(userId));
  }

  async getAccountSnapshots(
    userId: string,
    range: MonthRange & { accountIds?: ReadonlyArray<string> },
  ): Promise<Array<AccountSnapshotRow>> {
    const from = parseMonth(range.from);
    const to = parseMonth(range.to);
    if (from === null || to === null || from > to) {
      return [];
    }
    if (range.accountIds?.length === 0) {
      return [];
    }
    const params: Array<unknown> = [userId, from, to];
    let accounts = "";
    if (range.accountIds) {
      const ids = [...new Set(range.accountIds.filter((id) => UUID_PATTERN.test(id)))].map((id) =>
        id.toLowerCase(),
      );
      if (ids.length === 0) {
        return [];
      }
      params.push(ids);
      accounts = ' AND d."account_id" = ANY($4::uuid[])';
    }
    const columns = `d."account_id" AS "accountId", d."year", d."month", d."value", d."source"`;
    // In-range rows, plus each account's latest row before the range (the carry-forward seed), plus
    // the first row after it of an account held before it was added, when it has none by `to`: the
    // months before that row count its value.
    const rows = parseRows(
      "agent.account-snapshots",
      RawSnapshotRow,
      await this.accountDetailRepository.query(
        `SELECT ${columns} ${ownedDetails(`${accounts} AND ${MONTH_INDEX} BETWEEN $2 AND $3`)}
       UNION ALL
       SELECT * FROM (
         SELECT DISTINCT ON (d."account_id") ${columns}
           ${ownedDetails(`${accounts} AND ${MONTH_INDEX} < $2`)}
          ORDER BY d."account_id", d."year" DESC, d."month" DESC
       ) seeds
       UNION ALL
       SELECT "accountId", "year", "month", "value", "source" FROM (
         SELECT DISTINCT ON (d."account_id") ${columns}, ${MONTH_INDEX} AS "month_index"
           ${ownedDetails(`${accounts} AND a."held_before"`)}
          ORDER BY d."account_id", d."year", d."month"
       ) firsts WHERE "month_index" > $3`,
        params,
      ),
    );
    return rows.map((r) => ({
      accountId: String(r.accountId),
      year: Number(r.year),
      month: Number(r.month),
      value: Number(r.value),
      source: String(r.source),
    }));
  }

  async getDataCoverage(userId: string): Promise<Array<AccountCoverage>> {
    const owned = `SELECT d."account_id", ${MONTH_INDEX} AS idx, d."source" ${ownedDetails(' AND a."closed_on" IS NULL')}`;
    const summary = parseRows(
      "agent.data-coverage.summary",
      RawCoverageRow,
      await this.accountDetailRepository.query(
        `SELECT r."account_id" AS "accountId", MIN(r.idx)::int AS "first", MAX(r.idx)::int AS "last",
                COUNT(*)::int AS "recorded", array_agg(DISTINCT r."source") AS "sources"
           FROM (${owned}) r
          GROUP BY r."account_id"`,
        [userId],
      ),
    );
    const gaps = parseRows(
      "agent.data-coverage.gaps",
      RawGapRow,
      await this.accountDetailRepository.query(
        `SELECT g."account_id" AS "accountId", g."prev" + 1 AS "from", g.idx - 1 AS "to"
         FROM (
           SELECT t.*, ROW_NUMBER() OVER (PARTITION BY t."account_id" ORDER BY t.idx) AS rn
             FROM (
               SELECT r."account_id", r.idx,
                      LAG(r.idx) OVER (PARTITION BY r."account_id" ORDER BY r.idx) AS "prev"
                 FROM (${owned}) r
             ) t
            WHERE t.idx - t."prev" > 1
         ) g
        WHERE g.rn <= ${MAX_GAP_ROWS}
        ORDER BY g."account_id", g.idx`,
        [userId],
      ),
    );
    const gapsByAccount = new Map<string, Array<MonthRange>>();
    for (const g of gaps) {
      const list = gapsByAccount.get(String(g.accountId)) ?? [];
      list.push({
        from: monthLabel(Number(g.from)),
        to: monthLabel(Number(g.to)),
      });
      gapsByAccount.set(String(g.accountId), list);
    }
    return summary.map((s) => ({
      accountId: String(s.accountId),
      firstMonth: monthLabel(Number(s.first)),
      lastMonth: monthLabel(Number(s.last)),
      recordedMonths: Number(s.recorded),
      gaps: gapsByAccount.get(String(s.accountId)) ?? [],
      sources: parsePgArray(s.sources).sort(),
    }));
  }

  async getTaxRecords(
    userId: string,
    range: { fromDate: string; toDate: string },
  ): Promise<Array<McpTaxRecord>> {
    if (!isIsoDate(range.fromDate) || !isIsoDate(range.toDate)) {
      return [];
    }
    const rows = await this.taxRecordRepository
      .createQueryBuilder("t")
      .select(MCP_TAX_RECORD_SELECT)
      .where("t.user_id = :userId", { userId })
      .andWhere("t.date <= :toDate", { toDate: range.toDate })
      .andWhere(
        new Brackets((qb) =>
          qb
            .where("t.frequency = 'monthly' AND (t.end_date IS NULL OR t.end_date >= :fromDate)", {
              fromDate: range.fromDate,
            })
            .orWhere("t.frequency <> 'monthly' AND t.date >= :fromDate", {
              fromDate: range.fromDate,
            }),
        ),
      )
      .orderBy("t.date", "ASC")
      .getMany();
    // Notes are free text that no query tool needs, so they are not sent.
    return rows.map((t) => ({
      id: t.id,
      type: t.type,
      source: t.source,
      category: t.category,
      name: t.name,
      amount: Number(t.amount),
      frequency: t.frequency,
      date: t.date,
      endDate: t.endDate,
      accountId: t.accountId,
      updatedAt: t.updatedAt.toISOString(),
    }));
  }

  async getBudgetEntries(userId: string, options: { limit: number }): Promise<McpBudgetEntryPage> {
    // Bounded in SQL, with a count of every entry (same user filter) so the total stays honest.
    const [rows, total] = await this.budgetEntryRepository.findAndCount({
      where: { userId },
      select: BUDGET_ENTRY_COLUMNS,
      order: { createdAt: "ASC", id: "ASC" },
      // Clamped to 1..MAX_BUDGET_ENTRY_ROWS: TypeORM reads `take: 0` as no limit at all.
      take: Math.min(Math.max(Math.trunc(options.limit) || 1, 1), MAX_BUDGET_ENTRY_ROWS),
    });
    const entries = rows.map((b) => ({
      id: b.id,
      category: b.category,
      name: b.name,
      amount: Number(b.amount),
      frequency: b.frequency,
      isIncome: b.isIncome,
      isEssential: b.isEssential,
      ownership: b.ownership,
      sharePercent: b.sharePercent,
      linkKind: b.linkKind,
      linkAccountId: b.linkAccountId,
      startMonth: b.startMonth,
      endMonth: b.endMonth,
      amountChanges: b.amountChanges.map(({ month, amount }) => ({ month, amount })),
      dueMonths: b.dueMonths,
      oneOff: b.oneOff,
      paymentDay: b.paymentDay,
      updatedAt: b.updatedAt.toISOString(),
    }));
    return { entries, total };
  }

  async getInvoices(
    userId: string,
    options: { status?: McpInvoice["status"]; limit: number },
  ): Promise<McpInvoicePage> {
    // Bounded in SQL, with a count of every match (same user filter) so the total stays honest.
    const [rows, total] = await this.invoiceRepository.findAndCount({
      where: { userId, ...(options.status && { status: options.status }) },
      select: INVOICE_COLUMNS,
      order: { issueDate: "DESC", id: "DESC" },
      // Clamped to 1..MAX_INVOICE_ROWS: TypeORM reads `take: 0` as no limit at all.
      take: Math.min(Math.max(Math.trunc(options.limit) || 1, 1), MAX_INVOICE_ROWS),
    });
    const entries =
      rows.length === 0
        ? []
        : await this.workLogRepository.find({
            where: { userId, invoiceId: In(rows.map((r) => r.id)) },
            select: { id: true, invoiceId: true, hoursWorked: true, amount: true },
            order: { date: "ASC", id: "ASC" },
          });
    const byInvoice = new Map<string, Array<WorkLogEntry>>();
    for (const entry of entries) {
      if (entry.invoiceId) {
        byInvoice.set(entry.invoiceId, [...(byInvoice.get(entry.invoiceId) ?? []), entry]);
      }
    }
    const settings = await this.invoicingSettingsRepository.findOne({
      where: { userId },
      select: { id: true, updatedAt: true, invoicePrefix: true },
    });
    const prefix = settings?.invoicePrefix ?? DEFAULT_INVOICE_PREFIX;
    const invoices = rows.map((row): McpInvoice => {
      const linked = byInvoice.get(row.id) ?? [];
      const vatRatePct = row.vatRatePct === null ? null : Number(row.vatRatePct);
      // As the invoices page (InvoicingService toInvoiceDto): worked out from the entries by the
      // engine's one function, or the stored figures when it holds none (a void invoice).
      const live = calculateInvoiceTotals(
        linked.map((e) => ({ hoursWorked: Number(e.hoursWorked), amount: Number(e.amount) })),
        vatRatePct,
      );
      const stored = linked.length === 0;
      return {
        id: row.id,
        invoiceNumber: row.invoiceNumber,
        ownNumber: !isSequenceInvoiceNumber(row.invoiceNumber, prefix),
        status: row.status,
        clientName: row.clientName,
        issueDate: String(row.issueDate).slice(0, 10),
        dueDate: String(row.dueDate).slice(0, 10),
        paidDate: row.paidDate === null ? null : String(row.paidDate).slice(0, 10),
        lineCount: row.status === "void" ? (row.voidedEntryIds?.length ?? 0) : linked.length,
        subtotal: stored ? Number(row.subtotal) : live.subtotal,
        vatRatePct,
        vatAmount: stored ? Number(row.vatAmount) : live.vatAmount,
        total: stored ? Number(row.total) : live.total,
        inSelfAssessment: row.taxRecordId !== null,
        workLogEntryIds: linked.map((e) => e.id),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
    return {
      invoices,
      total,
      settingsUpdatedAt: settings ? settings.updatedAt.toISOString() : null,
    };
  }

  async getWorkLogEntries(
    userId: string,
    range: {
      fromDate: string;
      toDate: string;
      billed?: boolean;
      limit: number;
    },
  ): Promise<McpWorkLogPage> {
    if (!isIsoDate(range.fromDate) || !isIsoDate(range.toDate)) {
      return { entries: [], total: 0 };
    }
    const where: FindOptionsWhere<WorkLogEntry> = {
      userId,
      date: Between(range.fromDate, range.toDate),
      ...(range.billed === true && { invoiceId: Not(IsNull()) }),
      ...(range.billed === false && { invoiceId: IsNull() }),
    };
    // Bounded in SQL: at most MAX_WORK_LOG_ROWS rows are read, and a separate count (same where,
    // so the same user filter) keeps the total honest.
    const [rows, total] = await this.workLogRepository.findAndCount({
      where,
      select: WORK_LOG_COLUMNS,
      order: { date: "ASC", id: "ASC" },
      // Clamped to 1..MAX_WORK_LOG_ROWS: TypeORM reads `take: 0` as no limit at all.
      take: Math.min(Math.max(Math.trunc(range.limit) || 1, 1), MAX_WORK_LOG_ROWS),
    });
    const entries = rows.map((w) => ({
      id: w.id,
      date: String(w.date).slice(0, 10),
      description: w.description,
      clientName: w.clientName,
      hoursWorked: Number(w.hoursWorked),
      hourlyRate: Number(w.hourlyRate),
      amount: Number(w.amount),
      billed: w.invoiceId !== null,
      updatedAt: w.updatedAt.toISOString(),
    }));
    return { entries, total };
  }

  /** The currency every amount of the user is in, for the words written about them. */
  getCurrency(userId: string): Promise<string> {
    return personCurrency(this.userProfileRepository, userId);
  }

  async getUserFinancialData(
    userId: string,
    // Kept for the McpUserDataProvider interface: the raw input is the same either way, and
    // buildFlumpAiContextPack applies anonymizeInstitutions when it builds the pack.
    _options: { anonymizeInstitutions?: boolean } = {},
  ): Promise<McpFinancialData> {
    // The one assembler reads the profile, accounts, history, budget and tax records (each
    // query filtered by userId) and builds the picture the read tools report.
    const loaded = await this.financialPicture.load(userId);
    const { accounts, closedAccounts, accountDetails, budgetEntries, taxRecords } = loaded.rows;
    const profile = loaded.rows.profile ?? {};
    const baseline = userProfileToSavedBaseline(profile, userId);

    // Read only: no row means no saved plan (null), never a created default (E33). Retirement is
    // open to everyone (owner, 20 Nov 2026, superseding RD9).
    const planRow = await this.retirementPlanRepository.findOne({
      where: { userId },
    });

    return {
      currency: loaded.rows.profile?.currency || DEFAULT_CURRENCY,
      baseline,
      // Saved facts without defaults: safe to spend needs real take-home, not the baseline's.
      profileFacts: profileFactsFromProfile(profile),
      netWorthBasis: netWorthBasisFromProfile(profile),
      // The local server builds its own picture from this input, so it needs these as the basis.
      breathingRoomChoices: breathingRoomChoicesFromProfile(profile),
      accounts,
      ...(closedAccounts.length > 0 && { closedAccounts }),
      accountDetails,
      // The engine's one row mapper, as the web loaders use. Notes are never read into this
      // input: every path from here goes to an AI (the MCP tools, GET /mcp/input and the context
      // pack), and free-text notes never go to an AI, whatever the user's settings.
      budgetEntries: budgetEntries.map((b, i) => budgetEntryFromRow(b, i)),
      // Receipts (base64 blobs) and notes are never sent to MCP clients (E20-N15/N16).
      taxRecords: taxRecords.map((t) => ({
        id: t.id,
        type: t.type,
        source: t.source,
        category: t.category,
        name: t.name,
        amount: t.amount,
        frequency: t.frequency,
        date: t.date,
        endDate: t.endDate,
        notes: null,
      })),
      // For the MCP retirement tools only. Figures, ages and account ids, no free text, so the
      // anonymiser keeps them as it keeps the baseline age (which is derived from the same year).
      // The saved salary and pension rates go with the plan (E33 RD6): they are for the
      // retirement tools only, the same workplace contributions the web Retirement page counts.
      retirementPlan: planRow ? await this.planForTools(userId, planRow) : null,
      workplacePension: workplacePensionFromProfile(profile),
      birthYear: birthYearOf(profile.birthYear),
      countLifetimeIsaBonus:
        accounts.some(isLifetimeIsa) &&
        (await this.features.isEnabled("retirementLifetimeIsa", userId)),
      picture: loaded.picture,
    };
  }

  /**
   * The saved plan for the tools. Its spending changes and final salary pensions each go only while
   * their area is on for the person, so the tools count them exactly when the Retirement page does.
   */
  private async planForTools(
    userId: string,
    row: RetirementPlan,
  ): Promise<RetirementSavedPlanInput> {
    const plan = savedPlanInputFromRow(row);
    return { ...plan, ...(await this.planListsWhileOn(userId, plan)) };
  }

  private async profileChoicesWhileOn(
    userId: string,
    saved: Pick<
      UserProfile,
      "taxPotAccountId" | "taxPotPaymentsOnAccount" | "breathingRoomTargetMonths" | "goalOrder"
    >,
  ) {
    const [taxPot, target, inOrder] = await Promise.all([
      this.features.isEnabled("taxPot", userId),
      this.features.isEnabled("breathingRoomTarget", userId),
      this.features.isEnabled("goalsInOrder", userId),
    ]);
    const order = inOrder ? (saved.goalOrder ?? []) : [];
    const names = await goalOrderNames(
      { goals: this.accountGoalRepository, accounts: this.accountRepository },
      userId,
      order,
    );
    return {
      taxPotAccountId: taxPot ? (saved.taxPotAccountId ?? null) : null,
      taxPotPaymentsOnAccount: taxPot && Boolean(saved.taxPotPaymentsOnAccount),
      breathingRoomTargetMonths: target ? (saved.breathingRoomTargetMonths ?? null) : null,
      goalOrder: order.flatMap(({ kind, id }) =>
        names.has(`${kind}:${id}`) ? [{ kind, id }] : [],
      ),
    };
  }

  private async planListsWhileOn(
    userId: string,
    plan: Pick<RetirementSavedPlanInput, "spendingSteps" | "finalSalaryPensions">,
  ) {
    const whileOn = async <T>(key: FeatureKey, saved: ReadonlyArray<T> | null | undefined) =>
      saved?.length && (await this.features.isEnabled(key, userId)) ? [...saved] : [];
    return {
      spendingSteps: await whileOn("retirementSpendingByAge", plan.spendingSteps),
      finalSalaryPensions: await whileOn("retirementFinalSalary", plan.finalSalaryPensions),
    };
  }

  async queryTransactions(
    userId: string,
    filters: {
      accountId?: string;
      category?: string;
      startDate?: string;
      endDate?: string;
      limit?: number;
    },
  ) {
    const where: FindOptionsWhere<Transaction> = { userId };
    if (filters.accountId) {
      where.accountId = filters.accountId;
    }
    if (filters.category) {
      where.category = filters.category;
    }

    if (filters.startDate && filters.endDate) {
      where.timestamp = Between(new Date(filters.startDate), new Date(filters.endDate));
    } else if (filters.startDate) {
      where.timestamp = MoreThanOrEqual(new Date(filters.startDate));
    } else if (filters.endDate) {
      where.timestamp = LessThanOrEqual(new Date(filters.endDate));
    }

    const txs = await this.transactionRepository.find({
      where,
      order: { timestamp: "DESC" },
      take: filters.limit || 30,
    });

    return txs.map((tx) => ({
      id: tx.id,
      accountId: tx.accountId,
      amount: Number(tx.amount) || 0,
      description: tx.description,
      category: tx.category,
      timestamp: tx.timestamp.toISOString(),
    }));
  }
}
