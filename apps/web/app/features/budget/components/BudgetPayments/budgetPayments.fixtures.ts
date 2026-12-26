import type { BudgetPaymentsProps } from "./BudgetPayments";

const monthly = {
  category: "bills",
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
} as const;

export const budgetPaymentRows = (): BudgetPaymentsProps["rows"] => [
  { ...monthly, id: "gym", name: "Gym", amount: 30, paymentDay: 31 },
  { ...monthly, id: "rent", name: "Rent", amount: 900, paymentDay: 1 },
  { ...monthly, id: "phone", name: "Mobile phone", amount: 12.5, paymentDay: 14 },
  { ...monthly, id: "energy", name: "Energy", amount: 140 },
];
