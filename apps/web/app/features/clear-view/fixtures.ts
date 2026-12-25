import { selectClearViewFromRows } from "@flump/finance-engine/clear-view";
import type { ClearView } from "@flump/finance-engine/clear-view";

const account = (id: string, name: string, type: string, balance: number, more: object = {}) => ({
  id,
  name,
  type,
  balance,
  ...more,
});
const entry = (id: string, category: string, name: string, amount: number, isIncome = false) => ({
  id,
  category,
  name,
  amount,
  frequency: "monthly",
  isIncome,
  isEssential: !["fun", "save"].includes(id),
});

const TODAY = new Date("2026-12-25T12:00:00Z");

/** A household with a mortgage, a joint account, an overdraft and a pension left out of net worth. */
export const HOUSEHOLD_VIEW: ClearView = selectClearViewFromRows({
  today: TODAY,
  accounts: [
    account("cash", "Cash savings", "Saving", 5000),
    account("joint", "Joint account", "Current", 1200, { ownership: "joint", sharePercent: 50 }),
    account("isa", "Stocks and Shares ISA", "Investment", 4000),
    account("home", "Home (your estimate)", "Property", 175_000),
    account("pension", "Workplace pension", "Pension", 21_000),
    account("mortgage", "Mortgage", "Mortgage", 155_000),
    account("card", "Credit card", "Credit Card", 1200),
    account("current", "Everyday account", "Current", -150),
  ],
  budgetEntries: [
    entry("pay", "income", "Pay", 2277, true),
    entry("mortgage", "housing", "Mortgage payment", 800),
    entry("food", "expenses", "Groceries", 300),
    entry("bills", "bills", "Council tax and energy", 280),
    entry("fun", "expenses", "Going out", 250),
    entry("save", "savings", "Into savings", 150),
  ],
});

/** Nothing saved yet. */
export const EMPTY_VIEW: ClearView = selectClearViewFromRows({ today: TODAY });
