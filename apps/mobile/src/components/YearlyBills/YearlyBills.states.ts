import type { YearlyBillsProps } from "./YearlyBills";

const bill = (id: string, name: string, amount: number) => ({ id, name, amount, oneOff: false });
const breakdown = { id: "breakdown", name: "Breakdown cover", amount: 96 };
const onAddMonths = () => undefined;

export const yearlyBillsStates = {
  bills: {
    bills: {
      months: [
        { month: "2027-03", bills: [bill("car", "Car insurance", 600)] },
        { month: "2027-09", bills: [bill("tv", "TV licence", 180)] },
        { month: "2027-12", bills: [bill("home", "Home insurance", 480)] },
      ],
      monthly: 105,
      startingAmount: 285,
      noMonth: [breakdown],
    },
    onAddMonths,
  },
  covered: {
    bills: {
      months: [{ month: "2027-12", bills: [bill("home", "Home insurance", 480)] }],
      monthly: 40,
      startingAmount: 0,
      noMonth: [],
    },
  },
  noMonth: {
    bills: { months: [], monthly: 0, startingAmount: 0, noMonth: [breakdown] },
    onAddMonths,
  },
} satisfies Record<string, YearlyBillsProps>;
