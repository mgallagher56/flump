import { accountCategory, isLiabilityCategory } from "../account-category.js";
import { selectBreathingRoomTarget, savedBreathingRoomTarget } from "../breathing-room-target.js";
import { addBudgetMonths } from "../budget-dates.js";
import { businessCostTotals, businessPaymentTotals } from "../business-costs.js";
import { selectSavedNetWorthSeries } from "../check-in.js";
import { withClosedAccounts } from "../closed-accounts.js";
import { billsByMonth } from "../home-charts/bill-months.js";
import { readChartRows } from "../home-charts/data.js";
import { selectDatesAhead } from "../home-charts/dates.js";
import { savedRetirementPlan } from "../home-charts/retirement.js";
import type { HomeChartSavedData } from "../home-charts/types.js";
import { summarizeInvoicingKpis } from "../invoicing/index.js";
import { applyAccountShare } from "../joint-share.js";
import { countsTowardNetWorth } from "../net-worth-basis.js";
import { buildFinancialPicture, financialPictureInputFromRows } from "../picture/build.js";
import type { FinancialPicture } from "../picture/build.js";
import { isFigureKnown } from "../picture/figure.js";
import { profileFactsFromProfile } from "../picture/input.js";
import { comparePlan } from "../plan-comparison.js";
import { retirementHeadlineIncome } from "../retirement-page.js";
import { selectSelfAssessmentPage } from "../self-assessment-page.js";
import { selectTaxAllowances } from "../tax-allowances.js";
import { selectTaxPot } from "../tax-pot.js";
import { getUkTaxYearForDate } from "../uk-tax-year-calendar.js";
import { yearPlanFactsFromRows } from "../year-plan-facts.js";
import { YEAR_PLAN_MONTHS } from "../year-plan.js";
import type { YearPlanFacts } from "../year-plan.js";
import type {
  AccountCard,
  AllowancesCard,
  BillsAheadCard,
  BreathingRoomCard,
  BusinessCard,
  GoalsCard,
  GroupExpensesCard,
  HomeExtraCardFigures,
  HomeExtraCardRows,
  IncomeCard,
  LeftOverCard,
  NextDatesCard,
  RetirementIncomeCard,
  SavedPlanCard,
  TaxPotCard,
  WorkLogCard,
} from "./types.js";

/** Rows listed under a card's figure. */
const MOST_ROWS = 2;
const DATES_AHEAD_MONTHS = 12;
/** Months an account's line looks back. */
const ACCOUNT_MONTHS = 12;

const pennies = (n: number): number => Math.round(n * 100) / 100 || 0;
const sum = (amounts: ReadonlyArray<number>): number =>
  pennies(amounts.reduce((total, amount) => total + amount, 0));

/** What the cards share, each worked out once and only when a card asks for it. */
interface CardSource {
  rows: HomeExtraCardRows;
  data: () => HomeChartSavedData;
  picture: () => FinancialPicture;
  yearFacts: () => YearPlanFacts;
}

const once = <T>(make: () => T): (() => T) => {
  let made: { value: T } | null = null;
  return () => {
    made ??= { value: make() };
    return made.value;
  };
};

function cardSource(rows: HomeExtraCardRows): CardSource {
  const data = once(
    () => readChartRows({ ...rows, work: [], payHistory: null, checkedIn: false }).data,
  );
  return {
    rows,
    data,
    picture: once(() =>
      buildFinancialPicture(financialPictureInputFromRows(rows), { asOf: rows.now }),
    ),
    yearFacts: once(() =>
      yearPlanFactsFromRows({
        accounts: [...(rows.accounts ?? [])],
        details: [...(rows.accountDetails ?? [])],
        budgetEntries: [...(rows.budgetEntries ?? [])],
        profile: rows.profile,
        today: rows.now,
      }),
    ),
  };
}

function incomeCard({ rows, picture }: CardSource): IncomeCard | null {
  const { takeHome } = picture();
  if (!isFigureKnown(takeHome) || takeHome.value.monthly <= 0) {
    return null;
  }
  const { value } = takeHome;
  if (value.basis === "typed") {
    return { key: "income", monthly: value.monthly, salary: null, kept: null };
  }
  const { annualSalary } = profileFactsFromProfile(rows.profile);
  const beforeTax = sum(Object.values(value.monthlyParts));
  return {
    key: "income",
    monthly: value.monthly,
    salary: annualSalary ?? null,
    kept: beforeTax > 0 ? value.monthly / beforeTax : null,
  };
}

function leftOverCard({ picture }: CardSource): LeftOverCard | null {
  const { budget } = picture();
  if (!isFigureKnown(budget) || !budget.value.hasIncome) {
    return null;
  }
  const { income, outgoings, savings, surplus } = budget.value;
  return { key: "leftOver", income, goingOut: outgoings, saved: savings, leftOver: surplus };
}

function billsAheadCard({ rows, yearFacts }: CardSource): BillsAheadCard | null {
  const months = billsByMonth(yearFacts());
  const first = months.find(({ bills }) => bills.length > 0);
  const next = first?.bills[0];
  if (!first || !next) {
    return null;
  }
  return {
    key: "billsAhead",
    name: next.name,
    amount: next.amount,
    month: first.month,
    isOneOff: next.isOneOff,
    others: first.bills.length - 1,
    opensYearPlan: rows.opensYearPlan,
    months: months.map(({ month, amount }) => ({ month, amount })),
  };
}

function goalsCard({ data }: CardSource): GoalsCard | null {
  const goals = (data().goals ?? []).flatMap(({ label, accountName, saved, target, percent }) =>
    target !== null && percent !== null
      ? [{ name: label?.trim() || accountName, saved, target, percent }]
      : [],
  );
  // The nearest goal still being saved for, or the first of those already reached.
  const ahead = goals.filter(({ percent }) => percent < 100);
  const first = ahead.sort((a, b) => b.percent - a.percent)[0] ?? goals[0];
  return first
    ? {
        key: "goals",
        ...first,
        others: goals
          .filter((goal) => goal !== first)
          .slice(0, MOST_ROWS)
          .map(({ name, percent }) => ({ name, percent })),
      }
    : null;
}

function nextDatesCard({ data }: CardSource): NextDatesCard | null {
  const ahead = selectDatesAhead(
    { source: "dates", leftOut: [], months: DATES_AHEAD_MONTHS },
    data(),
  );
  const [next, ...others] = ahead.kind === "datesAhead" ? ahead.dates : [];
  return next ? { key: "nextDates", next, others: others.slice(0, MOST_ROWS) } : null;
}

function breathingRoomCard({ rows, picture }: CardSource): BreathingRoomCard | null {
  const { monthsOfCover } = picture();
  if (!isFigureKnown(monthsOfCover)) {
    return null;
  }
  const { value } = monthsOfCover;
  const target = rows.countsTarget ? savedBreathingRoomTarget(rows.profile) : null;
  const reached = target === null ? null : selectBreathingRoomTarget(target, value);
  return {
    key: "breathingRoom",
    months: value.months,
    target,
    covered: reached === null ? null : reached.status === "amount" ? reached.percent / 100 : 1,
  };
}

function retirementIncomeCard({ rows }: CardSource): RetirementIncomeCard | null {
  if (!rows.retirement) {
    return null;
  }
  const plan = savedRetirementPlan(rows, rows.retirement);
  return plan
    ? {
        key: "retirementIncome",
        age: plan.retirementAge,
        yearly: retirementHeadlineIncome(plan).middle,
        target: plan.targetYearlyIncome,
        isAfterTax: plan.estimatedYearlyIncomeAfterTaxGbp !== null,
      }
    : null;
}

function workLogCard({ rows, data }: CardSource): WorkLogCard | null {
  const { work, invoices } = rows;
  if (!work || !invoices || (work.length === 0 && invoices.length === 0)) {
    return null;
  }
  const { today } = data();
  const totals = summarizeInvoicingKpis(work, invoices, getUkTaxYearForDate(today));
  const thisMonth = work.filter(({ date }) => date.startsWith(today.slice(0, 7)));
  return {
    key: "workLog",
    waiting: totals.outstandingAmount,
    unpaidInvoices: totals.outstandingInvoiceCount,
    notBilled: totals.unbilledAmount,
    hoursThisMonth: sum(thisMonth.map(({ hoursWorked }) => hoursWorked)),
  };
}

function taxPotCard({ rows, data }: CardSource): TaxPotCard | null {
  const { profile } = rows;
  const facts = profileFactsFromProfile(profile);
  const { today } = data();
  const currentTaxYear = getUkTaxYearForDate(today);
  const accounts = withClosedAccounts(rows);
  const page = selectSelfAssessmentPage({
    records: rows.taxRecords ?? [],
    accounts,
    facts: {
      employmentType: facts.employmentType,
      annualSalary: facts.annualSalary ?? null,
      taxRegion: facts.taxRegion,
      isSalarySacrifice: facts.isSalarySacrifice,
    },
    chosenYear: null,
    currentTaxYear,
  });
  const pot = selectTaxPot({
    years: page.recordYears,
    estimates: page.estimates,
    currentTaxYear,
    today,
    accounts,
    accountId: profile?.taxPotAccountId,
    paymentsOnAccount: profile?.taxPotPaymentsOnAccount,
  });
  const next = (
    pot.payments
      ? pot.payments.list.map(({ amount, dueDate, counted }) => ({
          bill: amount,
          dueDate,
          counted,
        }))
      : pot.bills
  ).find(({ bill }) => bill > 0);
  return next
    ? {
        key: "taxPot",
        bill: next.bill,
        dueDate: next.dueDate,
        setAside: pot.account ? next.counted : null,
      }
    : null;
}

function groupExpensesCard({ rows }: CardSource): GroupExpensesCard | null {
  // Amounts in two currencies are never added up: the group used last says which one is shown.
  const open = (rows.groups ?? []).filter(({ yourBalance }) => yourBalance !== 0);
  const currency = open[0]?.currency;
  if (currency === undefined) {
    return null;
  }
  const groups = open
    .filter((group) => group.currency === currency)
    .map(({ name, yourBalance }) => ({ name, balance: yourBalance }));
  const balances = groups.map(({ balance }) => balance);
  return {
    key: "groupExpenses",
    currency,
    owed: sum(balances.filter((balance) => balance > 0)),
    owes: sum(balances.filter((balance) => balance < 0).map(Math.abs)),
    groups,
    leavesOutCurrency: groups.length < open.length,
  };
}

function allowancesCard({ rows }: CardSource): AllowancesCard | null {
  const facts = profileFactsFromProfile(rows.profile);
  if (facts.ukRules === false) {
    return null;
  }
  const { isa, taxYear } = selectTaxAllowances({
    accounts: [...(rows.accounts ?? [])],
    closedAccounts: [...(rows.closedAccounts ?? [])],
    facts,
    records: rows.taxRecords ?? [],
    today: rows.now,
  });
  return isa.used === null
    ? null
    : { key: "allowances", used: isa.used, allowance: isa.allowance, taxYear };
}

function savedPlanCard({ rows, yearFacts }: CardSource): SavedPlanCard | null {
  const plan = rows.plans?.[0];
  const sides = plan ? comparePlan(yearFacts(), plan.changes).periods[0].sides : null;
  if (!plan || !sides || sides.withPlan.leftOver === null || sides.yours.leftOver === null) {
    return null;
  }
  return {
    key: "savedPlan",
    id: plan.id,
    name: plan.name,
    withPlan: pennies(sides.withPlan.leftOver / YEAR_PLAN_MONTHS),
    yours: pennies(sides.yours.leftOver / YEAR_PLAN_MONTHS),
  };
}

function businessCard({ rows }: CardSource): BusinessCard | null {
  if (!rows.business) {
    return null;
  }
  const { name, costs, payments } = rows.business;
  const totals = businessCostTotals(costs);
  return totals.regular > 0
    ? {
        key: "business",
        name,
        aYear: totals.aYear,
        aMonth: totals.aMonth,
        costs: totals.regular,
        owedBack: businessPaymentTotals(payments).owedBack,
      }
    : null;
}

const SELECTORS: {
  [Key in HomeExtraCardFigures["key"]]: (
    source: CardSource,
  ) => Extract<HomeExtraCardFigures, { key: Key }> | null;
} = {
  income: incomeCard,
  leftOver: leftOverCard,
  billsAhead: billsAheadCard,
  goals: goalsCard,
  nextDates: nextDatesCard,
  breathingRoom: breathingRoomCard,
  retirementIncome: retirementIncomeCard,
  workLog: workLogCard,
  taxPot: taxPotCard,
  groupExpenses: groupExpensesCard,
  allowances: allowancesCard,
  savedPlan: savedPlanCard,
  business: businessCard,
};

/** The cards asked for that have something to show, in the order asked. */
export function selectHomeExtraCards(
  keys: ReadonlyArray<HomeExtraCardFigures["key"]>,
  rows: HomeExtraCardRows,
): Array<HomeExtraCardFigures> {
  const source = cardSource(rows);
  return keys.flatMap((key) => SELECTORS[key](source) ?? []);
}

const EVERY_ACCOUNT = { countProperty: true, countStudentLoan: true, countPension: true };

/** Each open account asked for, at the person's share, with the months recorded for it. */
export function selectAccountCards(
  accountIds: ReadonlyArray<string>,
  rows: Pick<HomeExtraCardRows, "accounts" | "accountDetails" | "now">,
  today: string,
): Array<AccountCard> {
  const currentMonth = today.slice(0, 7);
  const from = addBudgetMonths(currentMonth, -ACCOUNT_MONTHS);
  return accountIds.flatMap((accountId) => {
    const account = rows.accounts?.find(({ id }) => id === accountId);
    if (!account) {
      return [];
    }
    const months = selectSavedNetWorthSeries(
      [account],
      rows.accountDetails ?? [],
      currentMonth,
      EVERY_ACCOUNT,
    ).flatMap(({ month, accounts }) =>
      month >= from && accounts[0] ? [{ month, value: accounts[0].value }] : [],
    );
    const category = accountCategory(account);
    const owed = isLiabilityCategory(category) || category === "studentLoans";
    const saved = applyAccountShare(Number(account.balance ?? 0), account);
    // An account with no recorded month still has the balance it was saved with.
    const balance = months.at(-1)?.value ?? (owed ? Math.abs(saved) : saved);
    return [
      {
        key: "account" as const,
        accountId,
        name: account.name?.trim() || "Account",
        balance,
        owed,
        months,
        hasHistory: countsTowardNetWorth(category, EVERY_ACCOUNT),
      },
    ];
  });
}
