import type { PlanDto } from "@flump/api-contract";
import type {
  NextYearsFacts,
  PlanAddedLine,
  PlanAmountChange,
  PlanStop,
} from "@flump/finance-engine/plans";
import type { BudgetEntry } from "~/types/budget";
import type { PlanRows } from "./planBasis";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const TODAY = "2027-01-15";
export const VERSION = "2027-01-10T11:00:00.000Z";
export const PAY = id(1);
export const RENT = id(2);
export const SAVER = id(3);
export const GYM = id(4);
export const SAVER_ACCOUNT = id(20);
export const PLAN_ID = id(100);
const OTHER_PLAN_ID = id(101);
export const CAR = id(31);
export const RENT_UP = id(32);
export const PAY_STOPS = id(33);

const row = (over: Partial<BudgetEntry> & Pick<BudgetEntry, "id" | "name">): BudgetEntry => ({
  userId: "user_1",
  category: "expenses",
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isPrimaryIncome: false,
  isEssential: true,
  notes: null,
  isDefault: false,
  createdAt: VERSION,
  updatedAt: VERSION,
  ...over,
});

/** 2,400 in, 1,900 out (1,850 rent, 50 gym) and 200 saved: 300 left over every month. */
export const BUDGET_ROWS: Array<BudgetEntry> = [
  row({ id: PAY, name: "Pay", category: "income", amount: 2400, isIncome: true }),
  row({ id: RENT, name: "Rent", category: "housing", amount: 1850 }),
  row({ id: GYM, name: "Gym", amount: 50, isEssential: false }),
  row({ id: SAVER, name: "ISA", category: "savings", amount: 200, isEssential: false }),
];

const saver = {
  id: SAVER_ACCOUNT,
  userId: "user_1",
  name: "Easy access",
  type: "Saving",
  balance: 5000,
  ownership: "sole",
  sharePercent: null,
  isActive: true,
  createdAt: VERSION,
  updatedAt: VERSION,
};

export const PLAN_ROWS: PlanRows = {
  accounts: [saver],
  accountDetails: [],
  budgetEntries: BUDGET_ROWS,
  userProfile: null,
  today: TODAY,
};

export const NO_SAVINGS_ROWS: PlanRows = { ...PLAN_ROWS, accounts: [] };
export const EMPTY_ROWS: PlanRows = { ...PLAN_ROWS, budgetEntries: [] };

export const CAR_CHANGE: PlanAddedLine = {
  id: CAR,
  kind: "add",
  name: "Car",
  category: "expenses",
  isIncome: false,
  isEssential: false,
  amount: 4000,
  frequency: "monthly",
  startMonth: "2027-04",
  endMonth: "2027-04",
};
export const RENT_CHANGE: PlanAmountChange = {
  id: RENT_UP,
  kind: "amount",
  line: { entryId: RENT },
  lineName: "Rent",
  to: { amount: 1950, frequency: "monthly" },
  fromMonth: "2027-06",
  toMonth: null,
};
export const PAY_STOP: PlanStop = {
  id: PAY_STOPS,
  kind: "stop",
  line: { entryId: PAY },
  lineName: "Pay",
  fromMonth: "2027-03",
  toMonth: null,
};

export const CAR_PLAN: PlanDto = {
  id: PLAN_ID,
  name: "New car",
  changes: [CAR_CHANGE, RENT_CHANGE],
  createdAt: VERSION,
  updatedAt: VERSION,
};
export const PAY_PLAN: PlanDto = {
  id: OTHER_PLAN_ID,
  name: "Time away from work",
  changes: [PAY_STOP],
  createdAt: VERSION,
  updatedAt: VERSION,
};

export const NO_DATES: NextYearsFacts = { thisMonth: "2027-01", rows: [], debtNotes: [] };
export const NEXT_YEARS_FACTS: NextYearsFacts = {
  thisMonth: "2027-01",
  rows: [
    {
      kind: "yearlyBill",
      month: "2027-04",
      name: "Car insurance",
      basis: "saved",
      link: { entryId: id(5) },
    },
    {
      kind: "lineEnds",
      month: "2028-08",
      name: "Nursery",
      basis: "saved",
      link: { entryId: id(6) },
    },
    {
      kind: "fixedRateEnds",
      month: "2028-03",
      name: "Home mortgage",
      basis: "saved",
      link: { accountId: id(21) },
    },
    {
      kind: "goalReached",
      month: "2027-10",
      name: "New kitchen",
      basis: "estimate",
      link: { accountId: SAVER_ACCOUNT },
    },
    {
      kind: "debtPaidOff",
      month: "2027-10",
      name: "Car loan",
      basis: "estimate",
      link: { accountId: id(22) },
    },
    {
      kind: "mortgagePaidOff",
      month: "2045-06",
      name: "Home mortgage",
      basis: "estimate",
      link: { accountId: id(21) },
    },
  ],
  debtNotes: [],
};
