import type { BudgetMonth } from "@flump/finance-engine/budget-dates";
import { formatMonthYear, ordinalDay } from "@flump/format";

/** The day of the month a cost leaves the account. */
export const PAYMENT_DAY = {
  label: "Payment date",
  add: "Add payment date",
  set: "Set payment dates",
  hide: "Hide payment dates",
  none: "No payment date",
  shorterMonth: "In a shorter month this is the last day.",
} as const;

/** "Comes out on the 14th" from 14. */
export const paymentDayText = (day: number): string => `Comes out on the ${ordinalDay(day)}`;

/** Every choice of day, the first one leaving it unsaid. */
export const paymentDayOptions = (
  chosen: number | null,
): Array<{ value: string; label: string }> => [
  { value: "", label: chosen === null ? PAYMENT_DAY.add : PAYMENT_DAY.none },
  ...Array.from({ length: 31 }, (_, index) => ({
    value: String(index + 1),
    label: paymentDayText(index + 1),
  })),
];

/** The card on Budget that lists this month's costs by payment date. */
export const PAYMENTS_CARD = {
  title: "What comes out when",
  payment: { one: "payment", other: "payments" },
  description: (month: BudgetMonth, withoutDay: number): string => {
    const costs = `Costs with a payment date in ${formatMonthYear(`${month}-01`, { month: "long" })}.`;
    return withoutDay === 0
      ? costs
      : `${costs} ${withoutDay} ${withoutDay === 1 ? "other has" : "others have"} no date yet.`;
  },
} as const;
