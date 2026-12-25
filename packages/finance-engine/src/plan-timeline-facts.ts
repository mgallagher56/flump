import { accountCategory } from "./account-category.js";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import { selectBudgetBills } from "./budget-bills.js";
import { addBudgetMonths, budgetOneOffMonths } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { isBuyToLetAccount } from "./buy-to-let.js";
import { splitClosedAccounts } from "./closed-accounts.js";
import { debtPageDebts } from "./debt-page.js";
import { calculateDebtSchedule } from "./debt-payoff.js";
import { selectFixedRateEnds } from "./picture/selectors/housing-cost.js";
import type { NextYearsFacts, NextYearsKind, NextYearsRow } from "./plan-timeline.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import { goalMonthOf, selectSavingsGoals } from "./savings-goals.js";
import type { SavingsGoalRecord } from "./savings-goals.js";

export interface NextYearsFactsInput {
  now: Date;
  /** Every budget line whatever its dates (`yearPlanFactsFromRows`). */
  lines: ReadonlyArray<BudgetEntryItem>;
  accounts: ReadonlyArray<RawAccount>;
  details: ReadonlyArray<RawAccountDetail>;
  goals: ReadonlyArray<SavingsGoalRecord>;
}

const monthOf = ({ year, month }: { year: number; month: number }): BudgetMonth =>
  `${year}-${String(month).padStart(2, "0")}`;

const isEngineLine = ({ linked, linkedRowId }: BudgetEntryItem): boolean =>
  linked !== undefined && !linkedRowId;

function lineDates(line: BudgetEntryItem): Array<[NextYearsKind, BudgetMonth]> {
  const { startMonth, endMonth } = line;
  if (endMonth && budgetOneOffMonths(line) !== null) {
    return [[line.isIncome ? "oneOffIn" : "oneOffCost", endMonth]];
  }
  if (startMonth && startMonth === endMonth) {
    return [["lineOneMonth", startMonth]];
  }
  const dates: Array<[NextYearsKind, BudgetMonth]> = [];
  if (startMonth) {
    dates.push(["lineStarts", startMonth]);
  }
  if (endMonth) {
    dates.push(["lineEnds", endMonth]);
  }
  return dates;
}

function lineRows(
  lines: ReadonlyArray<BudgetEntryItem>,
  thisMonth: BudgetMonth,
): Array<NextYearsRow> {
  const { months } = selectBudgetBills(lines, thisMonth);
  return lines.flatMap((line) => {
    if (isEngineLine(line)) {
      return [];
    }
    const billed = months.flatMap(({ month, bills }): Array<[NextYearsKind, BudgetMonth]> =>
      bills.some(({ id, oneOff }) => id === line.id && !oneOff) ? [["yearlyBill", month]] : [],
    );
    return [...lineDates(line), ...billed].map(([kind, month]) => ({
      kind,
      month,
      name: line.name,
      basis: "saved" as const,
      link: { entryId: line.id },
    }));
  });
}

function goalRows(
  { goals, details, now }: NextYearsFactsInput,
  accounts: ReadonlyArray<RawAccount>,
): Array<NextYearsRow> {
  const own = accounts.filter((account) => accountCategory(account) !== "childSavings");
  return selectSavingsGoals({
    accounts: own,
    details,
    goals,
    today: goalMonthOf(now),
  }).goals.flatMap(({ id, time, label, accountName, accountId }): Array<NextYearsRow> =>
    time.status === "months"
      ? [
          {
            kind: label ? "goalReached" : "accountGoalReached",
            month: monthOf(time.reachBy),
            name: label ?? accountName,
            basis: "estimate",
            link: { accountId, goalId: id },
          },
        ]
      : [],
  );
}

function debtFacts(
  { details, now }: NextYearsFactsInput,
  accounts: ReadonlyArray<RawAccount>,
): { rows: Array<NextYearsRow>; notes: NextYearsFacts["debtNotes"] } {
  const debts = debtPageDebts(accounts, details);
  if (debts.some(({ aprKnown }) => aprKnown === false)) {
    return { rows: [], notes: [] };
  }
  const { schedule, promoRevertAssumed } = calculateDebtSchedule(debts, 0, "AVALANCHE", {
    referenceDate: now,
  });
  const notes: Array<NextYearsFacts["debtNotes"][number]> = [];
  if (promoRevertAssumed.length > 0) {
    notes.push("promoRevertAssumed");
  }
  if (debts.some(({ minimumPaymentEstimated }) => minimumPaymentEstimated === true)) {
    notes.push("minimumEstimated");
  }
  const rows = debts.flatMap(({ id, name }): Array<NextYearsRow> => {
    const paidOff = schedule.find(({ payments }) =>
      payments.some(({ debtId, isPaidOff }) => debtId === id && isPaidOff),
    );
    return paidOff
      ? [
          {
            kind: "debtPaidOff",
            month: paidOff.calendarDate,
            name,
            basis: "estimate",
            link: { accountId: id },
          },
        ]
      : [];
  });
  return { rows, notes };
}

function mortgageRow(account: RawAccount, thisMonth: BudgetMonth): Array<NextYearsRow> {
  const term = Number(account.termMonths ?? 0);
  if (
    !account.id ||
    !(term > 0) ||
    !(Math.abs(Number(account.balance ?? 0)) > 0) ||
    account.repaymentType === "interest-only"
  ) {
    return [];
  }
  return [
    {
      kind: "mortgagePaidOff",
      month: addBudgetMonths(thisMonth, term),
      name: account.name || "Mortgage",
      basis: "estimate",
      link: { accountId: account.id },
    },
  ];
}

/** Every month the person's own pages already show, for `selectNextFewYears`. */
export function nextYearsFacts(input: NextYearsFactsInput): NextYearsFacts {
  const thisMonth = monthOf(goalMonthOf(input.now));
  const accounts = splitClosedAccounts(input.accounts).open;
  const mortgages = accounts.filter(
    (account) => accountCategory(account) === "mortgages" && !isBuyToLetAccount(account),
  );
  const nameOf = new Map(mortgages.map(({ id, name }) => [id, name]));
  const debts = debtFacts(input, accounts);
  return {
    thisMonth,
    rows: [
      ...lineRows(input.lines, thisMonth),
      ...selectFixedRateEnds(mortgages, input.now).flatMap(
        ({ accountId, date, ended }): Array<NextYearsRow> =>
          ended
            ? []
            : [
                {
                  kind: "fixedRateEnds",
                  month: date.slice(0, 7),
                  name: nameOf.get(accountId) || "Mortgage",
                  basis: "saved",
                  link: { accountId },
                },
              ],
      ),
      ...goalRows(input, accounts),
      ...debts.rows,
      ...mortgages.flatMap((account) => mortgageRow(account, thisMonth)),
    ],
    debtNotes: debts.notes,
  };
}
