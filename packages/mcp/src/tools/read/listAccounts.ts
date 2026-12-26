import {
  ACCOUNT_OWNERSHIPS,
  AccountSubtype,
  AccountType,
  etagFor,
  IsoDate,
  MORTGAGE_REPAYMENT_TYPES,
  RatePeriods,
  STUDENT_LOAN_PLANS,
} from "@flump/api-contract";
import { MCP_NOTICE, PortfolioSnapshot, withClosedAccounts } from "@flump/finance-engine";
import type { RawAccount } from "@flump/finance-engine";
import { z } from "zod";
import { dataSetOn, isBorrowingRate, notSharedMissing } from "../../data-access.js";
import { defineFlumpTool } from "../../define-tool.js";
import {
  ACCOUNT_CATEGORIES,
  ASK_NO_ACCOUNTS,
  capMissing,
  indexAccounts,
  loadReadModel,
  round2,
} from "./common.js";
import type { Missing } from "./common.js";

const CATEGORIES = ACCOUNT_CATEGORIES;

const result = z.object({
  accounts: z.array(
    z.object({
      id: z.string(),
      /** The version stage_changes sends back with an edit or delete of this account. */
      version: z.string().optional(),
      /** True when the bank keeps it up to date: stage_changes cannot delete, close, rename or retype it. */
      bankConnected: z.boolean(),
      label: z.string(),
      category: z.enum(CATEGORIES),
      type: AccountType.optional(),
      accountSubtype: AccountSubtype.optional(),
      ownership: z.enum(ACCOUNT_OWNERSHIPS),
      heldBefore: z.boolean(),
      balanceGbp: z.number(),
      /** The percentage balanceGbp is taken at: 100 when sole, the user's share when joint (E34). */
      sharePercent: z.number(),
      isLiability: z.boolean(),
      /** A cash (current) account's rate is its arranged overdraft's, never savings interest. */
      interestRatePct: z.number().nullable(),
      /** Debts only; left out while the user has not shared their debt details. */
      aprStatus: z.enum(["known", "unknown"]).optional(),
      /** Mortgages only, when stored: remaining term in months. */
      termMonths: z.number().nullable().optional(),
      /** Mortgages only, when stored: the day the fixed rate ends (YYYY-MM-DD). */
      fixedRateEndDate: z.string().nullable().optional(),
      repaymentType: z.enum(MORTGAGE_REPAYMENT_TYPES).optional(),
      ratePeriods: RatePeriods.optional(),
      linkedAccountId: z.string().optional(),
      /** Paid in each month, or paid off a debt, for the whole account. Null on a pension that has none stored. */
      monthlyContributionGbp: z.number().nullable().optional(),
      creditLimitGbp: z.number().optional(),
      promoZeroPercentUntil: z.string().optional(),
      studentLoanPlan: z.enum(STUDENT_LOAN_PLANS).optional(),
    }),
  ),
  closedAccounts: z.array(
    z.object({
      id: z.string(),
      version: z.string().optional(),
      label: z.string(),
      type: AccountType.optional(),
      closedOn: z.string(),
    }),
  ),
  /** Number of accounts in this response (after the category filter), not the user's total. */
  returnedCount: z.number(),
});

/** The stored row's version for stage_changes, or undefined when it has no valid timestamp. */
function versionOf(raw: RawAccount | undefined): string | undefined {
  const at: unknown = raw?.updatedAt;
  if (!(at instanceof Date) && typeof at !== "string") {
    return undefined;
  }
  const time = new Date(at);
  return Number.isNaN(time.getTime()) ? undefined : etagFor(time);
}

const versionField = (raw: RawAccount | undefined) => {
  const version = versionOf(raw);
  return version === undefined ? {} : { version };
};

/** Stored mortgage terms, validated: anything malformed is reported as not stored (null). */
function mortgageDetails(raw: RawAccount | undefined) {
  const term = Number(raw?.termMonths);
  const end = raw?.fixedRateEndDate;
  return {
    termMonths: raw?.termMonths != null && Number.isInteger(term) && term >= 0 ? term : null,
    fixedRateEndDate: parsed(IsoDate, end) ?? null,
  };
}

const SavedRatePeriods = RatePeriods.refine((periods) => periods.length > 0);

const parsed = <T>(schema: z.ZodType<T>, value: unknown): T | undefined =>
  schema.safeParse(value).data;

const amountOf = (value: number | string | null | undefined): number | undefined =>
  value == null || !Number.isFinite(Number(value)) ? undefined : round2(Number(value));

const borrowingDetails = (raw: RawAccount) => ({
  creditLimitGbp: amountOf(raw.creditLimit),
  promoZeroPercentUntil: parsed(IsoDate, raw.promoZeroPercentUntil),
  studentLoanPlan: parsed(z.enum(STUDENT_LOAN_PLANS), raw.studentLoanPlan),
  ratePeriods: parsed(SavedRatePeriods, raw.ratePeriods),
});

export const listAccounts = defineFlumpTool({
  name: "list_accounts",
  title: "List accounts",
  description:
    "Lists the user's accounts with a short opaque id, a label, category and balance. A joint account's balance is the user's share, given as sharePercent, while its monthly amount is the whole account's. Debts, mortgages and student loans show the amount owed as a positive number, with isLiability true. Category childSavings is a savings or investment account the user marked as a child's money: it is in none of the user's totals. Mortgages add the remaining term and fixed-rate end date, and pensions the monthly contribution, when stored (null when not). Any other detail stage_changes can edit is given when it is saved and left out when it is not; the credit limit, 0% end date, student loan plan, dated rates and a debt's monthly payment also need the user to share their debt details. linkedAccountId is the property a mortgage is on. closedAccounts lists the accounts the user has closed, which are in no total. Each account has the version stage_changes takes to propose an edit or delete; bankConnected accounts cannot be deleted, closed, renamed or change type by an agent. Institution names are replaced with generic labels unless the user has turned on personal details.",
  input: {
    category: z
      .enum(CATEGORIES)
      .optional()
      .describe("Only accounts in this category, such as debt or savings"),
  },
  result,
  async handler({ category }, ctx) {
    const m = await loadReadModel(ctx);
    const missing: Array<Missing> = [];
    if (m.accounts.length === 0) {
      missing.push(ASK_NO_ACCOUNTS);
    }
    const refs = new Map(m.accounts.map((a) => [m.idOf("acc", a.id), m.refOf(a)]));
    const rawById = new Map((m.raw.accounts ?? []).map((a) => [String(a.id), a]));
    // What borrowing costs is "Debt details", so its rate goes while that set is off.
    const debtShared = dataSetOn(ctx, "debt");
    const listed = m.accounts.filter((a) => !category || a.category === category);
    const rows = listed.map((a) => {
      const raw = rawById.get(a.id);
      const monthly = a.monthlyContributionKnown
        ? (amountOf(raw?.monthlyContribution) ?? null)
        : null;
      const isBorrowing = a.isLiability || a.category === "studentLoans";
      return {
        id: m.idOf("acc", a.id),
        ...versionField(raw),
        bankConnected: raw?.connectionId != null,
        label: m.labelOf(a),
        category: a.category,
        type: parsed(AccountType, raw?.type),
        accountSubtype: parsed(AccountSubtype, raw?.accountSubtype),
        ownership: raw?.ownership === "joint" ? ("joint" as const) : ("sole" as const),
        heldBefore: raw?.heldBefore !== false,
        balanceGbp: round2(a.nominalBalance),
        sharePercent: a.sharePercent,
        isLiability: a.isLiability,
        interestRatePct:
          a.interestRateKnown && (debtShared || !isBorrowingRate(a.category))
            ? a.interestRate
            : null,
        ...(a.category === "debt" &&
          debtShared && {
            aprStatus: a.interestRateKnown ? ("known" as const) : ("unknown" as const),
          }),
        ...(a.category === "mortgages" && {
          ...mortgageDetails(raw),
          repaymentType: parsed(z.enum(MORTGAGE_REPAYMENT_TYPES), raw?.repaymentType),
          linkedAccountId: raw?.linkedAccountId ? m.idOf("acc", raw.linkedAccountId) : undefined,
        }),
        ...((a.category === "pensions" || (monthly !== null && (debtShared || !isBorrowing))) && {
          monthlyContributionGbp: monthly,
        }),
        ...(raw && debtShared && borrowingDetails(raw)),
      };
    });
    const closedById = new Map((m.raw.closedAccounts ?? []).map((a) => [String(a.id), a]));
    const all = indexAccounts(
      ctx,
      new PortfolioSnapshot(withClosedAccounts(m.raw), []).getResolvedAccounts(),
    );
    const closedAccounts = all.accounts.flatMap((a) => {
      const raw = closedById.get(a.id);
      const closedOn = parsed(IsoDate, raw?.closedOn);
      return closedOn && (!category || a.category === category)
        ? [
            {
              id: all.idOf("acc", a.id),
              ...versionField(raw),
              label: all.labelOf(a),
              type: parsed(AccountType, raw?.type),
              closedOn,
            },
          ]
        : [];
    });
    const unknownDebt = rows.filter((r) => r.aprStatus === "unknown");
    const debtMissing: Array<Missing> = [];
    for (const r of unknownDebt) {
      debtMissing.push({
        field: `accounts.${r.id}.interestRatePct`,
        why: `The APR on ${refs.get(r.id) ?? "Debt account"} (${r.id}) is not recorded.`,
        askUser: `What is the APR on your ${refs.get(r.id) ?? "Debt account"}?`,
      });
    }
    missing.push(
      ...capMissing(debtMissing, {
        field: "accounts.interestRatePct",
        why: "Several debts have no recorded APR.",
        askUser: "What is the APR on each of your debts?",
      }),
    );
    if (!debtShared && listed.some((a) => isBorrowingRate(a.category))) {
      missing.push(notSharedMissing("debt", "accounts.interestRatePct"));
    }
    return {
      result: { accounts: rows, closedAccounts, returnedCount: rows.length },
      provenance: { accounts: "account_balances" },
      missing,
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as listAccountsResult };
