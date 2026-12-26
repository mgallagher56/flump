import type { BudgetPaymentsProps } from "./BudgetPayments";

export const budgetPaymentsStates = {
  payments: {
    month: "2027-02",
    payments: [
      { id: "rent", name: "Rent", day: 1, amount: 900 },
      { id: "phone", name: "Mobile phone", day: 14, amount: 12.5 },
      { id: "gym", name: "Gym", day: 28, amount: 30 },
    ],
    withoutDay: 2,
  },
  allDated: {
    month: "2027-02",
    payments: [{ id: "rent", name: "Rent", day: 1, amount: 900 }],
    withoutDay: 0,
  },
} satisfies Record<string, BudgetPaymentsProps>;
