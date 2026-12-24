import { AI_DATA_SETS } from "@flump/api-contract";
import {
  closedMonthOf,
  getUkCalendarDate,
  isFigureKnown,
  MCP_NOTICE,
  PortfolioSnapshot,
  resolveNetWorthScope,
  selectBudgetTotals,
  selectNetWorthSeries,
} from "@flump/finance-engine";
import { moneyFormat } from "@flump/format";
import { z } from "zod";
import { dataSetOn, notSharedMissing } from "../../data-access.js";
import { defineFlumpTool } from "../../define-tool.js";
import { FlumpToolError } from "../../errors.js";
import { monthLabel, parseMonth } from "../../provider/in-memory.js";
import type { McpServerContext } from "../../types.js";
import {
  ASK_NO_ACCOUNTS,
  budgetLeavesOutAssumptions,
  budgetWithoutUnshared,
  indexAccounts,
  loadReadModel,
  missingIncome,
  missingLinkedLines,
  NET_WORTH_LEFT_OUT_VALUES,
  netWorthBasisNotes,
  round2,
} from "./common.js";
import type { Missing } from "./common.js";

const result = z.object({
  netWorthGbp: z.number(),
  assetsGbp: z.number(),
  liabilitiesGbp: z.number(),
  liquidCashGbp: z.number(),
  investmentsGbp: z.number(),
  pensionsGbp: z.number(),
  propertyGbp: z.number(),
  consumerDebtGbp: z.number(),
  mortgageGbp: z.number(),
  /**
   * The saved student loan balance. Null for an asOfMonth answer unless the user counts student
   * loans in net worth, when it is the recorded month-end balance.
   */
  studentLoanGbp: z.number(),
  accountCount: z.number(),
  debtCount: z.number(),
  monthlyIncomeGbp: z.number().nullable(),
  /**
   * The monthly essentials Breathing room divides by: essential budget entries without savings
   * or debt entries, plus the larger of saved debt minimums and debt entries.
   */
  monthlyEssentialSpendGbp: z.number().nullable(),
  /**
   * Left over each month, as the Budget page shows it: income entries minus spending and savings
   * entries. The key name is kept for existing clients; saved minimums are not subtracted again.
   */
  monthlySurplusAfterStoredMinimumsGbp: z.number().nullable(),
  emergencyRunwayMonths: z.number().nullable(),
  /** "YYYY-MM" when the balances are as at a past month, else null (current balances). */
  asOfMonth: z.string().nullable(),
  /**
   * What net worth leaves out under the user's choices, in display order: property,
   * mortgage, studentLoan; homeValueMissing means a mortgage counts with no home value saved.
   */
  netWorthLeavesOut: z.array(z.enum(NET_WORTH_LEFT_OUT_VALUES)),
  notes: z.array(z.string()),
});

export const getFinancialSnapshot = defineFlumpTool({
  name: "get_financial_snapshot",
  title: "Summary of your figures",
  description:
    "Summary of the user's figures in one call: net worth, what they own (assetsGbp), what they owe (liabilitiesGbp), cash, investments, pensions, debts and, when a budget exists, the amount left over each month (monthlySurplusAfterStoredMinimumsGbp: income entries minus spending and savings entries, the figure the Budget page shows) and breathing room (emergencyRunwayMonths: how long current, savings and investment balances (pensions left out) would cover the essentials; one decimal place, where the app shows it to the nearest half month in monthlyEssentialSpendGbp). Built only from recorded accounts and budget entries; a budget figure is null when the user has not shared the budget, or a data set it counts, with AI. Anything not recorded is null and listed in missing[] with a question to ask the user. Pass asOfMonth (in the form 2025-04) for balances as at the end of a past month, from recorded monthly history (budget figures are then null, as the budget is not kept by month). Net worth follows the user's choices for property, student loans and pensions; netWorthLeavesOut lists what it leaves out. Call this first for a summary.",
  input: {
    asOfMonth: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM, such as 2025-04")
      .optional()
      .describe(
        "Month in the form 2025-04. Gives balances as at the end of that past month. Leave out for current balances.",
      ),
  },
  result,
  maxTokens: 1500,
  async handler({ asOfMonth }, ctx) {
    // A past month needs only the accounts and that month's rows, never the whole history.
    if (asOfMonth) {
      return historicalSnapshot(ctx, asOfMonth);
    }
    const m = await loadReadModel(ctx);
    const { netWorth } = m.picture;
    if (!dataSetOn(ctx, "budget")) {
      return withoutBudget(m);
    }
    const budget = isFigureKnown(m.picture.budget) ? m.picture.budget.value : null;
    const cover = isFigureKnown(m.picture.monthsOfCover) ? m.picture.monthsOfCover.value : null;
    // Linked lines whose saved fact is not set (take-home pay, the housing payment).
    const notSet = new Set(
      m.picture.budgetRows.filter((row) => row.notSet && row.linked).map((row) => row.linked),
    );
    const missing: Array<Missing> = [];
    const provenance: Record<string, string> = {
      netWorthGbp: "account_balances",
      debtCount: "account_balances",
    };

    if (m.accounts.length === 0) {
      missing.push(ASK_NO_ACCOUNTS);
    }

    // Income and left over are null without an income entry, or with a linked line not set (the
    // picture's totals are then unknown): no salary-based guess, never a £0 line counted. They are
    // null too while a linked line they count reads a data set the user has not shared.
    const shared = budgetWithoutUnshared(ctx, m.picture);
    const { incomeHidden } = shared;
    const surplusHidden = shared.offSets.length > 0;
    const debts = m.snapshot.toDebtItems();
    // The essentials count the saved debt minimums ("Debt details") as well as the budget's lines.
    const minimumsHidden = debts.length > 0 && !dataSetOn(ctx, "debt");
    const essentialsHidden = shared.spendingOffSets.length > 0 || minimumsHidden;
    // Breathing room also takes off the income lines the user keeps, which can be take-home pay.
    const runwayHidden = essentialsHidden || (incomeHidden && (cover?.keptIncome ?? 0) > 0);
    const notSetMissing = missingLinkedLines(shared.rows, m.picture.takeHome);
    missing.push(...notSetMissing);
    // With a line left out, income is summed from the lines that show: a hidden line that is Not
    // set makes the picture's own totals unknown, and says nothing about income.
    const shownTotals = surplusHidden
      ? selectBudgetTotals(shared.rows.filter((row) => !row.notSet))
      : m.picture.budget;
    const shownIncome =
      isFigureKnown(shownTotals) && shownTotals.value.hasIncome ? shownTotals.value.income : null;
    const income = incomeHidden || notSetMissing.length > 0 ? null : shownIncome;
    const surplus = !surplusHidden && budget?.hasIncome ? budget.surplus : null;
    for (const set of AI_DATA_SETS) {
      const off = shared.offSets.includes(set);
      const inEssentials =
        shared.spendingOffSets.includes(set) || (set === "debt" && minimumsHidden);
      const inIncome = off && incomeHidden && set === "profile";
      const fields = [
        ...(inIncome ? ["monthlyIncomeGbp"] : []),
        ...(inEssentials ? ["monthlyEssentialSpendGbp"] : []),
        ...(off ? ["monthlySurplusAfterStoredMinimumsGbp"] : []),
        ...(inEssentials || (inIncome && runwayHidden) ? ["emergencyRunwayMonths"] : []),
      ];
      if (fields.length > 0) {
        missing.push(notSharedMissing(set, fields.join(",")));
        for (const field of fields) {
          provenance[field] = "not_shared";
        }
      }
    }
    if (incomeHidden) {
      // Said above.
    } else if (income === null) {
      if (notSetMissing.length === 0) {
        missing.push(missingIncome(m.picture));
      }
      provenance.monthlyIncomeGbp = "not_available";
      provenance.monthlySurplusAfterStoredMinimumsGbp = "not_available";
    } else {
      provenance.monthlyIncomeGbp = "budget_entries";
      if (!surplusHidden) {
        provenance.monthlySurplusAfterStoredMinimumsGbp = "budget_entries";
      }
    }
    // The essentials the Dashboard shows beside Breathing room (monthsOfCover.monthlyEssentials):
    // essential entries without savings or debt entries, plus the larger of saved debt minimums
    // and debt entries, so a payment recorded in both places counts once.
    const essential = cover && !essentialsHidden ? cover.monthlyEssentials : null;
    const runway = cover && !runwayHidden ? cover.months : null;
    if (essentialsHidden || runwayHidden) {
      // Said above.
    } else if (cover) {
      provenance.emergencyRunwayMonths = "account_balances_and_budget_entries";
    } else if (!notSet.has("housing")) {
      missing.push({
        field: "monthlyEssentialSpendGbp",
        why: "No essential spending entries in the budget, so breathing room cannot be worked out.",
        askUser:
          "Roughly how much do you spend each month on essentials (rent or mortgage, bills, food)?",
      });
    }
    const assumptions: Array<{ field: string; source: "default" | "derived"; reason: string }> = [
      // They say what the take-home line leaves out, so they go with it.
      ...(incomeHidden ? [] : budgetLeavesOutAssumptions(m.picture.budget)),
    ];
    const estimatedCount = debts.filter((d) => d.minimumPaymentEstimated).length;
    if (essential !== null && estimatedCount > 0) {
      assumptions.push({
        field: "monthlyEssentialSpendGbp",
        source: "default",
        reason: `No minimum payment is saved for ${estimatedCount} of the debts, so the essentials use an estimate for them: the greater of ${moneyFormat(0).format(25)} or 2.5% of the balance.`,
      });
      missing.push({
        field: "debts.minimumPayment",
        why: `No minimum payment is saved for ${estimatedCount} of the debts, so the essentials and breathing room use an estimate for them.`,
        askUser: "What is the minimum monthly payment on each of your debts?",
      });
    }

    return {
      result: {
        netWorthGbp: round2(netWorth.netWorth),
        assetsGbp: round2(netWorth.totalAssets),
        liabilitiesGbp: round2(netWorth.totalLiabilities),
        liquidCashGbp: round2(netWorth.liquidCash),
        investmentsGbp: round2(netWorth.investments),
        pensionsGbp: round2(netWorth.pensions),
        propertyGbp: round2(netWorth.property),
        consumerDebtGbp: round2(m.picture.debt.consumerDebt),
        mortgageGbp: round2(m.picture.debt.mortgage),
        studentLoanGbp: round2(netWorth.studentLoans),
        accountCount: m.accounts.length,
        debtCount: m.picture.debt.debtCount,
        monthlyIncomeGbp: income,
        monthlyEssentialSpendGbp: essential,
        monthlySurplusAfterStoredMinimumsGbp: surplus,
        emergencyRunwayMonths: runway,
        asOfMonth: null,
        netWorthLeavesOut: m.netWorthLeavesOut,
        notes: [
          ...netWorthBasisNotes(m.basis, m.netWorthLeavesOut),
          "Left over is income minus spending and savings entries in the budget, as on the Budget page.",
        ],
      },
      provenance,
      missing,
      assumptions,
      notice: MCP_NOTICE,
    };
  },
});

/** The budget figures this tool nulls while the user has not shared their budget. */
const BUDGET_FIELDS = [
  "monthlyIncomeGbp",
  "monthlyEssentialSpendGbp",
  "monthlySurplusAfterStoredMinimumsGbp",
  "emergencyRunwayMonths",
] as const;

/**
 * The current snapshot with the budget left out (AI data access: the budget set is off). Income,
 * essentials, left over and breathing room all come from the budget, so they are null and one
 * missing[] entry says the budget is not shared. The balances are the accounts set's own.
 */
function withoutBudget(m: Awaited<ReturnType<typeof loadReadModel>>) {
  const { netWorth } = m.picture;
  const missing: Array<Missing> = [
    ...(m.accounts.length === 0 ? [ASK_NO_ACCOUNTS] : []),
    notSharedMissing("budget", BUDGET_FIELDS.join(",")),
  ];
  return {
    result: {
      netWorthGbp: round2(netWorth.netWorth),
      assetsGbp: round2(netWorth.totalAssets),
      liabilitiesGbp: round2(netWorth.totalLiabilities),
      liquidCashGbp: round2(netWorth.liquidCash),
      investmentsGbp: round2(netWorth.investments),
      pensionsGbp: round2(netWorth.pensions),
      propertyGbp: round2(netWorth.property),
      consumerDebtGbp: round2(m.picture.debt.consumerDebt),
      mortgageGbp: round2(m.picture.debt.mortgage),
      studentLoanGbp: round2(netWorth.studentLoans),
      accountCount: m.accounts.length,
      debtCount: m.picture.debt.debtCount,
      monthlyIncomeGbp: null,
      monthlyEssentialSpendGbp: null,
      monthlySurplusAfterStoredMinimumsGbp: null,
      emergencyRunwayMonths: null,
      asOfMonth: null,
      netWorthLeavesOut: m.netWorthLeavesOut,
      notes: [
        ...netWorthBasisNotes(m.basis, m.netWorthLeavesOut),
        "The user has not shared their budget with AI, so the budget figures are null.",
      ],
    },
    provenance: {
      netWorthGbp: "account_balances",
      debtCount: "account_balances",
      ...Object.fromEntries(BUDGET_FIELDS.map((field) => [field, "not_shared"])),
    },
    missing,
    notice: MCP_NOTICE,
  };
}

/** A basis that counts every account, for reading each account's month-end value. */
const COUNT_EVERY_ACCOUNT = {
  countProperty: true,
  countStudentLoan: true,
  countPension: true,
} as const;

/** Balances as at the end of a past month, from the recorded monthly rows (carry-forward, E30). */
async function historicalSnapshot(ctx: McpServerContext, asOfMonth: string) {
  const asOf = parseMonth(asOfMonth) as number;
  // Month keys are Europe/London months (E30), so "now" is the London month too.
  if (asOf > (parseMonth(getUkCalendarDate(new Date()).slice(0, 7)) as number)) {
    throw new FlumpToolError("INVALID_ARGUMENT", "asOfMonth is in the future.", {
      field: "asOfMonth",
      hint: "Use a past or the current month, or omit it for current balances.",
    });
  }
  const [openAccounts, closedAccounts, basis] = await Promise.all([
    ctx.dataProvider.getAccounts(ctx.token.userId),
    ctx.dataProvider.getClosedAccounts(ctx.token.userId),
    ctx.dataProvider.getNetWorthBasis(ctx.token.userId),
  ]);
  // One closed since that month was still held then; one closed by then is not in it.
  const rawAccounts = [
    ...openAccounts,
    ...closedAccounts.filter((a) => (closedMonthOf(a) ?? "") > asOfMonth),
  ];
  const m = indexAccounts(ctx, new PortfolioSnapshot(rawAccounts, []).getResolvedAccounts());
  const leftOut = resolveNetWorthScope(rawAccounts, basis).leftOut;
  // Every account's month-end value is read, so the category parts (propertyGbp, mortgageGbp,
  // studentLoanGbp) show the recorded amounts whatever the basis; only the net worth totals
  // apply it, as on the current path.
  const tracked = m.accounts;
  const rows =
    tracked.length === 0
      ? []
      : await ctx.dataProvider.getAccountSnapshots(ctx.token.userId, {
          from: asOfMonth,
          to: asOfMonth,
          accountIds: tracked.map((a) => a.id),
        });
  const held = new Set(rawAccounts.flatMap((a) => (a.heldBefore === true ? [String(a.id)] : [])));
  const series = selectNetWorthSeries(
    tracked.map((a) => ({ id: a.id, type: a.rawType, heldBefore: held.has(a.id) })),
    rows,
    COUNT_EVERY_ACCOUNT,
    { through: monthLabel(asOf) },
  );
  const point = series.find((p) => p.month === asOfMonth);
  const values = new Map((point?.accounts ?? []).map((v) => [v.accountId, v.value]));
  const raw = rawAccounts.filter((a) => values.has(String(a.id)));
  const s = new PortfolioSnapshot(
    raw.map((a) => ({ ...a, balance: values.get(String(a.id)) })),
    [],
  );
  const missing: Array<Missing> = [];
  if (m.accounts.length === 0) {
    missing.push(ASK_NO_ACCOUNTS);
  } else if (values.size === 0) {
    missing.push({
      field: "accountHistory",
      why: `No month-end balance is recorded on or before ${asOfMonth}.`,
      askUser: "Would you like to record month-end balances for your accounts for that month?",
    });
  } else if (values.size < tracked.length) {
    missing.push({
      field: "accountHistory.accounts",
      why: `Accounts with no month-end balance on or before ${asOfMonth} are left out: ${tracked.length - values.size} of ${tracked.length}.`,
      askUser: "Would you like to record month-end balances for the accounts with no history?",
    });
  }
  const later = (point?.accounts ?? []).filter((v) => v.beforeFirstRecord).length;
  const carried = (point?.accounts ?? []).filter((v) => v.carried).length - later;
  return {
    result: {
      netWorthGbp: round2(s.getTotalNetWorth(basis)),
      assetsGbp: round2(s.getTotalAssets(basis)),
      liabilitiesGbp: round2(s.getTotalLiabilities(basis)),
      liquidCashGbp: round2(s.getTotalLiquidCash()),
      investmentsGbp: round2(s.getTotalInvestments()),
      pensionsGbp: round2(s.getTotalPensions()),
      propertyGbp: round2(s.getTotalProperty()),
      consumerDebtGbp: round2(s.getTotalConsumerDebt()),
      mortgageGbp: round2(s.getTotalMortgageBalance()),
      studentLoanGbp: round2(s.getTotalStudentLoans()),
      accountCount: values.size,
      debtCount: s.toDebtItems().length,
      monthlyIncomeGbp: null,
      monthlyEssentialSpendGbp: null,
      monthlySurplusAfterStoredMinimumsGbp: null,
      emergencyRunwayMonths: null,
      asOfMonth,
      netWorthLeavesOut: leftOut,
      notes: [
        `Balances are month-end values recorded for ${asOfMonth}. Accounts repeating their last earlier value because nothing was recorded that month: ${carried} of ${values.size}.`,
        ...(later > 0
          ? [
              `Accounts the user already had but added to Flump after ${asOfMonth}, counted at their first recorded balance: ${later} of ${values.size}.`,
            ]
          : []),
        "Budget figures are not kept by month, so they are null here.",
        ...netWorthBasisNotes(basis, leftOut),
      ],
    },
    provenance: { netWorthGbp: "account_history", monthlyIncomeGbp: "not_historical" },
    missing,
    notice: MCP_NOTICE,
  };
}

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as getFinancialSnapshotResult };
