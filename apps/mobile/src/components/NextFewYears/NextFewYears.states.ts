import { savedPlan } from "../../data/savedPlansTestData";
import type { NextFewYearsProps } from "./NextFewYears";

const noop = () => undefined;
const facts: NextFewYearsProps["facts"] = {
  thisMonth: "2026-12",
  rows: [
    {
      kind: "yearlyBill",
      month: "2027-04",
      name: "Car insurance",
      basis: "saved",
      link: { entryId: "bill" },
    },
    {
      kind: "goalReached",
      month: "2027-10",
      name: "New kitchen",
      basis: "estimate",
      link: { accountId: "savings" },
    },
    {
      kind: "debtPaidOff",
      month: "2027-10",
      name: "Car loan",
      basis: "estimate",
      link: { accountId: "loan" },
    },
    {
      kind: "mortgagePaidOff",
      month: "2045-06",
      name: "Home mortgage",
      basis: "estimate",
      link: { accountId: "mortgage" },
    },
  ],
  debtNotes: [],
};
const dates: NextFewYearsProps = {
  facts,
  goalsFailed: false,
  closed: [],
  plusOn: true,
  needsPlus: false,
  plans: [savedPlan()],
  onOpenPage: noop,
  onOpenPlan: noop,
  onOpenPlus: noop,
};

export const nextFewYearsStates = {
  dates,
  empty: { ...dates, facts: { ...facts, rows: [] }, plans: [] },
  loading: { ...dates, facts: null },
  goalsFailed: { ...dates, goalsFailed: true },
  needsPlus: { ...dates, needsPlus: true },
} satisfies Record<string, NextFewYearsProps>;
