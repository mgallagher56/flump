import type { DatedBudgetLinesProps } from "./DatedBudgetLines";

const line = { frequency: "monthly" as const, ownership: "sole" as const, sharePercent: null };

const spending = { isIncome: false, notSet: false };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const datedBudgetLinesStates = {
  all: {
    month: "2026-12",
    changes: [
      {
        month: "2027-04",
        changes: [
          {
            id: "phone",
            name: "Phone",
            ...spending,
            kind: "changes",
            monthlyBefore: 20,
            monthlyAfter: 25,
          },
        ],
        leftOver: 1025,
      },
      {
        month: "2027-09",
        changes: [
          {
            id: "nursery",
            name: "Nursery",
            ...spending,
            kind: "ends",
            monthlyBefore: 650,
            monthlyAfter: 0,
          },
          {
            id: "school",
            name: "School clubs",
            ...spending,
            kind: "starts",
            monthlyBefore: 0,
            monthlyAfter: 90,
          },
        ],
        leftOver: -40,
      },
    ],
    upcoming: [{ ...line, id: "school", name: "School clubs", amount: 90, startMonth: "2027-09" }],
    ended: [{ ...line, id: "gym", name: "Gym", amount: 35, endMonth: "2026-10" }],
  },
  none: { month: "2026-12", changes: [], upcoming: [], ended: [] },
} satisfies Record<string, DatedBudgetLinesProps>;
