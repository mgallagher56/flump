import { accountCategory } from "./account-category.js";
import type { FigureWorking } from "./figure-working.js";
import { budgetRefusalNotice, ratesContextOn } from "./home-strip.js";
import { buildFinancialPicture, financialPictureInputFromRows } from "./picture/build.js";
import type { FinancialPicture, FinancialPictureRows } from "./picture/build.js";
import { isRecordActiveInTaxYear } from "./tax-calculator.js";
import type { DebtItem } from "./types.js";
import { getUkCalendarDate, getUkTaxYearForDate } from "./uk-tax-year-calendar.js";
import type { UkTaxYearContext } from "./uk-tax-year-calendar.js";

export interface HomeBudgetCard {
  hasData: boolean;
  spending: number | null;
  spendingMissing: boolean;
  monthsOfCover: number | null;
  notice: string | null;
  working: FigureWorking | null;
}

export interface HomeDebtCard {
  hasData: boolean;
  aprUnknown: boolean;
  debtFreeDate: string | null;
  assumesRevertRate: boolean;
  /** The debts behind the date; empty without one. */
  debts: ReadonlyArray<DebtItem>;
  working: FigureWorking | null;
}

export interface HomeBalanceCard {
  hasData: boolean;
  balance: number | null;
  working: FigureWorking | null;
}

export interface HomeTaxCard {
  hasData: boolean;
  due: number | null;
  notes: ReadonlyArray<string>;
  missing: ReadonlyArray<string>;
  notice: string | null;
  working: FigureWorking | null;
}

export interface HomeCards {
  budget: HomeBudgetCard;
  debt: HomeDebtCard;
  savings: HomeBalanceCard;
  pension: HomeBalanceCard;
  mortgage: HomeBalanceCard;
  tax: HomeTaxCard;
  rates: UkTaxYearContext | null;
}

export interface HomeCardsRows extends FinancialPictureRows {
  completedSteps?: ReadonlyArray<string> | null;
  today: Date;
}

function budgetCard(picture: FinancialPicture, rows: HomeCardsRows): HomeBudgetCard {
  const { budget, monthsOfCover } = picture;
  const known = budget.status === "known";
  const hasSpending = known && budget.value.outgoings > 0;
  return {
    hasData:
      known ||
      (rows.budgetEntries?.length ?? 0) > 0 ||
      (rows.completedSteps?.includes("budget") ?? false),
    spending: hasSpending ? budget.value.outgoings : null,
    spendingMissing: known && !hasSpending,
    monthsOfCover: known && monthsOfCover.status === "known" ? monthsOfCover.value.months : null,
    notice: budgetRefusalNotice(picture),
    working: hasSpending ? budget.value.workings.outgoings : null,
  };
}

function debtCard({ debtSummary }: FinancialPicture): HomeDebtCard {
  const hasData = debtSummary !== null && debtSummary.totalDebt > 0;
  const debtFreeDate = hasData ? debtSummary.debtFreeDate : null;
  return {
    hasData,
    aprUnknown: hasData && debtSummary.debts.some((debt) => debt.aprKnown === false),
    debtFreeDate,
    assumesRevertRate: debtFreeDate !== null && (debtSummary?.promoRevertAssumed.length ?? 0) > 0,
    debts: debtFreeDate === null ? [] : (debtSummary?.debts ?? []),
    working: debtFreeDate === null ? null : (debtSummary?.workings.debtFreeDate ?? null),
  };
}

function balanceCard(
  known: boolean,
  balance: number,
  working: FigureWorking | null,
  hasData = known,
): HomeBalanceCard {
  return { hasData, balance: known ? balance : null, working: known ? working : null };
}

function taxCard(picture: FinancialPicture, rows: HomeCardsRows, taxYear: string): HomeTaxCard {
  const figure = picture.estimatedTaxDue;
  const known = figure.status === "known";
  return {
    hasData: (rows.taxRecords ?? []).some((record) => isRecordActiveInTaxYear(record, taxYear)),
    due: known ? figure.value.amount : null,
    notes: known ? (figure.assumptions ?? []) : [],
    missing: known ? [] : figure.missing,
    notice: known ? null : (figure.notice ?? null),
    working: known ? figure.value.working : null,
  };
}

/** The one financial picture Home's figures are read from, with the rates and tax year it uses. */
export function homePictureFromRows(rows: HomeCardsRows): {
  picture: FinancialPicture;
  rates: UkTaxYearContext | null;
  taxYear: string;
} {
  const rates = ratesContextOn(rows.today);
  const taxYear = rates?.ratesYear ?? getUkTaxYearForDate(getUkCalendarDate(rows.today));
  const picture = buildFinancialPicture(financialPictureInputFromRows(rows), {
    asOf: rows.today,
    taxYear: rates?.ratesYear,
  });
  return { picture, rates, taxYear };
}

/** Home's six section cards from the saved rows, every figure read from the one financial picture. */
export function selectHomeCardsFromRows(rows: HomeCardsRows): HomeCards {
  return homeCardsFromPicture(rows, homePictureFromRows(rows));
}

/** The same cards from a picture already built from those rows. */
export function homeCardsFromPicture(
  rows: HomeCardsRows,
  { picture, rates, taxYear }: ReturnType<typeof homePictureFromRows>,
): HomeCards {
  const accounts = rows.accounts ?? [];
  const hasPension = accounts.some((account) => account.type === "Pension");
  const hasMortgage = accounts.some((account) => account.type === "Mortgage");
  const mortgage = Math.abs(picture.debt.mortgage);
  return {
    budget: budgetCard(picture, rows),
    debt: debtCard(picture),
    savings: balanceCard(
      accounts.some((account) => ["savings", "investments"].includes(accountCategory(account))),
      picture.savings.balance,
      picture.savings.working,
    ),
    pension: balanceCard(
      hasPension,
      picture.netWorth.pensions,
      picture.pensionPotsWorking,
      hasPension || (rows.completedSteps?.includes("pension") ?? false),
    ),
    mortgage: balanceCard(
      hasMortgage && mortgage > 0,
      mortgage,
      picture.mortgageBalanceWorking,
      hasMortgage,
    ),
    tax: taxCard(picture, rows, taxYear),
    rates,
  };
}
