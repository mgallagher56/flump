import type { YearlyBillsProps } from "./YearlyBills";

const yearly = {
  category: "bills",
  frequency: "annual",
  isIncome: false,
  isEssential: true,
} as const;

export const yearlyBillRows = (): YearlyBillsProps["rows"] => [
  { ...yearly, id: "car", name: "Car insurance", amount: 600, dueMonths: [3] },
  { ...yearly, id: "tv", name: "TV licence", amount: 180, dueMonths: [9] },
  { ...yearly, id: "home", name: "Home insurance", amount: 480, dueMonths: [12] },
  { ...yearly, id: "breakdown", name: "Breakdown cover", amount: 96 },
];
