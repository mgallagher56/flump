import { etagFor } from "@flump/api-contract";
import {
  canAccountTakePayoffGoal,
  isPayoffGoal,
  MCP_NOTICE,
  PAYOFF_GOAL_MORTGAGE_NOTE,
  payoffGoalDebtFromAccount,
  payoffGoalLines,
  selectPayoffGoal,
} from "@flump/finance-engine";
import { moneyFormat } from "@flump/format";
import { z } from "zod";
import { dataSetOn, notSharedMissing } from "../../data-access.js";
import { defineFlumpTool } from "../../define-tool.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import { ASK_NO_ACCOUNTS, capMissing, loadReadModel, round2 } from "./common.js";
import type { Missing } from "./common.js";

const result = z.object({
  debts: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      type: z.string(),
      /** Null while the user has not shared their accounts, as is every figure built on it. */
      balanceGbp: z.number().nullable(),
      aprPct: z.number().nullable(),
      aprStatus: z.enum(["known", "unknown"]),
      /** Null for an estimated minimum while balances are not shared: it is worked out from one. */
      minimumPaymentGbp: z.number().nullable(),
      minimumPaymentStatus: z.enum(["stored", "estimated"]),
    }),
  ),
  totalConsumerDebtGbp: z.number().nullable(),
  overdrawnGbp: z.number().nullable(),
  totalMinimumPaymentsGbp: z.number().nullable(),
  /**
   * Month and year the consumer debts clear on minimum payments alone (no extra), as the Debt
   * page and the Dashboard show it. Null when there is no consumer debt, when any APR is not
   * recorded, when the minimums do not pay it off within 30 years, or while balances are not shared.
   */
  debtFreeDateOnMinimums: z.string().nullable(),
  weightedAprPct: z.number().nullable(),
  mortgageGbp: z.number().nullable(),
  studentLoanGbp: z.number().nullable(),
  /**
   * Each paid-off-by month the user has set on a credit card, loan or mortgage (one per debt),
   * with what it takes as the account page says it. Changed through stage_changes, kind
   * debt_payoff_goal, with this id and version.
   */
  payoffGoals: z.array(
    z.object({
      /** Short id for stage_changes (goal_...). */
      id: z.string(),
      version: z.string(),
      /** The debt's short id (acc_...), as debts[].id and list_accounts give it. */
      accountId: z.string(),
      /** The month to have it paid off by, YYYY-MM. */
      targetMonth: z.string().nullable(),
      /**
       * plan: worked out; paid-off: nothing is owed; date-passed: the month has passed; too-far:
       * more than 50 years ahead; no-apr: no interest rate saved, so not worked out.
       */
      status: z
        .enum(["plan", "paid-off", "no-date", "date-passed", "too-far", "no-apr"])
        .nullable(),
      /** The monthly payment that clears the whole balance by then, rounded up to the pound. */
      monthlyNeededGbp: z.number().nullable(),
      /** Payments left up to and including the month. */
      months: z.number().nullable(),
      /** Interest charged along the way at that payment. */
      interestGbp: z.number().nullable(),
      /** How much more than the saved monthly payment it takes; null without a saved payment. */
      extraNeededGbp: z.number().nullable(),
      /** The month the saved payment clears it (YYYY-MM), or null. */
      savedPaymentClearsBy: z.string().nullable(),
      /** What the account page says about this goal, word for word. */
      lines: z.array(z.string()),
    }),
  ),
  notes: z.array(z.string()),
});

/** Whole pounds as the account page shows them: £1,234. */
const pounds = (value: number) => moneyFormat(0).format(value);
const monthOf = (m: { year: number; month: number }) =>
  `${m.year}-${String(m.month).padStart(2, "0")}`;

/** The figures that go while the user has not shared their accounts, as missing[] names them. */
const BALANCE_FIELDS = [
  "debts.balanceGbp",
  "debts.minimumPaymentGbp (estimated)",
  "totalMinimumPaymentsGbp (when one is estimated)",
  "totalConsumerDebtGbp",
  "overdrawnGbp",
  "debtFreeDateOnMinimums",
  "weightedAprPct",
  "mortgageGbp",
  "studentLoanGbp",
  "payoffGoals",
];

export const getDebtOverview = defineFlumpTool({
  name: "get_debt_overview",
  title: "Debt overview",
  description:
    "The user's debts: each consumer debt with balance, APR and minimum payment, plus totals for overdrafts, mortgage and student loans, and the month the debts clear on minimum payments alone (debtFreeDateOnMinimums, the date the Debt page shows; null when an APR is not recorded). payoffGoals lists each paid-off-by month the user has set on a card, loan or mortgage, with the monthly payment it takes as the account page states it; stage_changes (kind debt_payoff_goal) proposes setting, changing or removing one. An unrecorded APR is reported as null with aprStatus unknown and a question in missing[]; it is never guessed. Minimum payments that are not recorded are estimated and flagged. No payoff schedules. While the user has not shared Accounts and net worth, balances, totals, payoff dates and anything worked out from a balance are null.",
  input: {},
  result,
  maxTokens: 1500,
  async handler(_input, ctx) {
    const [m, goals] = await Promise.all([
      loadReadModel(ctx),
      ctx.dataProvider.getSavingsGoals(ctx.token.userId),
    ]);
    // Balances are "Accounts and net worth". While that set is off, every figure worked out from
    // one goes with it; rates and saved minimum payments stay.
    const balancesShared = dataSetOn(ctx, "accounts");
    const items = m.snapshot.toDebtItems();
    const byId = new Map(m.accounts.map((a) => [a.id, a]));
    const aprMissing: Array<Missing> = [];

    const debts = items.map((d) => {
      const acct = byId.get(d.id);
      const id = m.idOf("acc", d.id);
      const label = acct ? m.labelOf(acct) : "Debt";
      const ref = acct ? m.refOf(acct) : "Debt account";
      if (!d.aprKnown) {
        aprMissing.push({
          field: `debts.${id}.aprPct`,
          why: `The APR on ${ref} (${id}) is not recorded, so interest cost cannot be worked out.`,
          askUser: `What is the APR on your ${ref}?`,
        });
      }
      return {
        id,
        label,
        type: d.type ?? "loan",
        balanceGbp: round2(d.balanceGbp ?? d.balance ?? 0),
        aprPct: d.aprKnown ? (d.interestRateApr ?? d.apr ?? 0) : null,
        aprStatus: d.aprKnown ? ("known" as const) : ("unknown" as const),
        minimumPaymentGbp: round2(d.minimumPaymentGbp ?? d.minimumPayment ?? 0),
        minimumPaymentStatus: d.minimumPaymentEstimated
          ? ("estimated" as const)
          : ("stored" as const),
      };
    });

    const missing: Array<Missing> = [
      ...(!balancesShared && m.accounts.length > 0
        ? [notSharedMissing("accounts", BALANCE_FIELDS.join(","))]
        : []),
      ...(m.accounts.length === 0 ? [ASK_NO_ACCOUNTS] : []),
      ...capMissing(aprMissing, {
        field: "debts.aprPct",
        why: "Several debts have no recorded APR, so interest cost cannot be worked out.",
        askUser: "What is the APR on each of your debts?",
      }),
    ];
    const known = debts.filter((d) => d.aprPct !== null);
    const knownBalance = known.reduce((s, d) => s + d.balanceGbp, 0);
    const weightedApr =
      knownBalance > 0
        ? Math.round(
            (known.reduce((s, d) => s + d.balanceGbp * (d.aprPct ?? 0), 0) / knownBalance) * 100,
          ) / 100
        : null;

    const hasEstimated = debts.some((d) => d.minimumPaymentStatus === "estimated");
    const summary = m.picture.debtSummary;
    const notes = [
      "Student loans are income-contingent and not counted as debt here.",
      ...(known.length < debts.length
        ? ["The average rate (weightedAprPct) covers debts with a known APR only."]
        : []),
      ...(hasEstimated
        ? [
            `Some minimum payments are estimates: the greater of ${pounds(25)} or 2.5% of the balance.${balancesShared ? "" : " They are left out, with their total, while balances are not shared."}`,
          ]
        : []),
      ...(balancesShared && summary?.debtFreeDate === null
        ? [
            "debtFreeDateOnMinimums is null because an APR is not recorded or the minimum payments do not pay off the debt within 30 years.",
          ]
        : []),
    ];

    // Paid-off-by months (owner, 18 Dec 2026): a month and no amount on a card, loan or mortgage,
    // worked out by the one finance-engine function the account page reads.
    const key = shortIdKey(ctx.token);
    const now = new Date();
    const rawById = new Map((m.raw.accounts ?? []).map((a) => [String(a.id ?? ""), a]));
    const payoffGoals = goals.flatMap((goal) => {
      const account = rawById.get(goal.accountId);
      if (
        !account ||
        !canAccountTakePayoffGoal(account.type) ||
        !isPayoffGoal(goal, account.type)
      ) {
        return [];
      }
      const targetDate = String(goal.targetDate).slice(0, 10);
      const outcome = selectPayoffGoal({
        debt: payoffGoalDebtFromAccount(account),
        targetDate,
        now,
      });
      const plan = outcome.status === "plan" ? outcome : null;
      const lines = payoffGoalLines(outcome, targetDate, pounds);
      return [
        {
          id: shortId(key, "goal", goal.id),
          version: etagFor(goal.updatedAt),
          accountId: shortId(key, "acc", goal.accountId),
          targetMonth: targetDate.slice(0, 7),
          status: outcome.status,
          monthlyNeededGbp: plan ? plan.monthlyNeeded : null,
          months: plan ? plan.months : null,
          interestGbp: plan ? round2(plan.interest) : null,
          extraNeededGbp: plan ? plan.extraNeeded : null,
          savedPaymentClearsBy: plan?.nowClearsBy ? monthOf(plan.nowClearsBy) : null,
          lines: account.type === "Mortgage" ? [...lines, PAYOFF_GOAL_MORTGAGE_NOTE] : lines,
        },
      ];
    });

    if (!balancesShared) {
      return {
        result: {
          debts: debts.map((d) => ({
            ...d,
            balanceGbp: null,
            minimumPaymentGbp: d.minimumPaymentStatus === "estimated" ? null : d.minimumPaymentGbp,
          })),
          totalConsumerDebtGbp: null,
          overdrawnGbp: null,
          totalMinimumPaymentsGbp: hasEstimated ? null : m.picture.debt.monthlyMinimums,
          debtFreeDateOnMinimums: null,
          weightedAprPct: null,
          mortgageGbp: null,
          studentLoanGbp: null,
          // The ids stay, so the user can still ask for a goal to be changed or removed.
          payoffGoals: payoffGoals.map(({ id, version, accountId }) => ({
            id,
            version,
            accountId,
            targetMonth: null,
            status: null,
            monthlyNeededGbp: null,
            months: null,
            interestGbp: null,
            extraNeededGbp: null,
            savedPaymentClearsBy: null,
            lines: [],
          })),
          notes,
        },
        provenance: { debts: "account_balances", payoffGoals: "account_goals" },
        missing,
        notice: MCP_NOTICE,
      };
    }
    return {
      result: {
        debts,
        totalConsumerDebtGbp: round2(m.picture.debt.consumerDebt),
        overdrawnGbp: round2(m.accounts.reduce((s, a) => s + a.overdrawnAmount, 0)),
        totalMinimumPaymentsGbp: m.picture.debt.monthlyMinimums,
        debtFreeDateOnMinimums: summary?.debtFreeDate ?? null,
        weightedAprPct: weightedApr,
        mortgageGbp: round2(m.picture.debt.mortgage),
        studentLoanGbp: round2(m.picture.debt.studentLoans),
        payoffGoals,
        notes,
      },
      provenance: { debts: "account_balances", payoffGoals: "account_goals" },
      missing,
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as getDebtOverviewResult };
