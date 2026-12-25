import { holdPendingMonth, selectSavedNetWorthSeries } from "../check-in.js";
import { withClosedAccounts } from "../closed-accounts.js";
import {
  countsTowardNetWorth,
  netWorthBasisFromProfile,
  resolveNetWorthScope,
} from "../net-worth-basis.js";
import { heldPay } from "../pay-history.js";
import type { PayAnswers, SavedPayChange } from "../pay-history.js";
import { buildFinancialPicture, financialPictureInputFromRows } from "../picture/build.js";
import type { FinancialPicture, FinancialPictureRows } from "../picture/build.js";
import { isFigureKnown } from "../picture/figure.js";
import { PortfolioSnapshot } from "../portfolio.js";
import { goalMonthOf, selectSavingsGoals } from "../savings-goals.js";
import type { SavingsGoalRecord } from "../savings-goals.js";
import { getUkCalendarDate } from "../uk-tax-year-calendar.js";
import type { HomeChartBalance, HomeChartSavedData, HomeChartWorkDay } from "./types.js";

export interface HomeChartRows extends FinancialPictureRows {
  profile?: (FinancialPictureRows["profile"] & PayAnswers) | null;
  /** This month's check-in is finished. */
  checkedIn: boolean;
  goals: ReadonlyArray<SavingsGoalRecord> | null;
  payHistory: ReadonlyArray<SavedPayChange> | null;
  work: ReadonlyArray<HomeChartWorkDay> | null;
  now: Date;
}

/** The saved rows as the charts read them, under the person's own net worth choices. */
export function readChartRows(rows: HomeChartRows): {
  data: HomeChartSavedData;
  picture: FinancialPicture;
} {
  const today = getUkCalendarDate(rows.now);
  const currentMonth = today.slice(0, 7);
  const accounts = rows.accounts ?? [];
  const details = rows.accountDetails ?? [];
  const everyAccount = withClosedAccounts({
    accounts: [...accounts],
    closedAccounts: [...(rows.closedAccounts ?? [])],
  });
  const basis = netWorthBasisFromProfile(rows.profile);
  const input = financialPictureInputFromRows(rows);
  const picture = buildFinancialPicture(input, { asOf: rows.now });
  const {
    housingStatus: _status,
    monthlyHousingCost: _cost,
    propertyOwnershipShare: _share,
    ...facts
  } = input.profile;
  const snapshot = new PortfolioSnapshot([...accounts], [...details]);
  const data: HomeChartSavedData = {
    today,
    accounts: everyAccount.map(({ id, name, type }) => ({ id, name, type })),
    balances: snapshot
      .getResolvedAccounts()
      .filter(({ category }) => countsTowardNetWorth(category, basis))
      .map(({ id, nominalBalance, isLiability, category }): HomeChartBalance => ({
        accountId: id,
        value: nominalBalance,
        owed: isLiability || category === "studentLoans",
      })),
    series: holdPendingMonth(
      selectSavedNetWorthSeries(everyAccount, details, currentMonth, basis),
      { accounts: everyAccount, details, currentMonth, checkedIn: rows.checkedIn },
    ),
    netWorthLeftOut: resolveNetWorthScope([...accounts], basis).leftOut,
    budgetRows: picture.budgetRowsEveryMonth,
    goals: rows.goals
      ? selectSavingsGoals({ accounts, details, goals: rows.goals, today: goalMonthOf(rows.now) })
          .goals
      : null,
    reminderAccounts: accounts.map(({ type, fixedRateEndDate, promoZeroPercentUntil }) => ({
      type: type ?? "",
      fixedRateEndDate,
      promoZeroPercentUntil,
    })),
    selfAssessment: isFigureKnown(picture.estimatedTaxDue),
    facts,
    pay: heldPay(rows.profile ?? {}, facts.ukRules !== false),
    payHistory:
      rows.payHistory?.map(({ kind, amount, startMonth, current }) => ({
        kind,
        amount,
        startMonth,
        current,
      })) ?? null,
    work: rows.work,
  };
  return { data, picture };
}
