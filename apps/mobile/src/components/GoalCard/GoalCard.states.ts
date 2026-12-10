import type { GoalCardProps } from "./GoalCard";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const goalCardStates = {
  /** A holiday part saved, with an estimate and savings after spending, on the Savings screen. */
  saving: {
    title: "Holiday",
    progress: "£1,200 of £3,000 saved.",
    percent: 40,
    lines: [
      "Estimated time to reach it: 9 months, around September 2027.",
      "You set this for August 2027.",
      "Spent today, it would leave your savings at £7,600.",
      "Spent in September 2027, your savings could be £9,950.",
    ],
    accountName: "Easy access savings",
    onOpenAccount: noop,
    onChange: noop,
    onRemove: noop,
  },
  /** Already reached, on the account screen (no account line). */
  reached: {
    title: "New laptop",
    progress: "£1,500 of £1,500 saved.",
    percent: 100,
    lines: [
      "The account already holds this amount.",
      "Spent today, it would leave your savings at £9,100.",
    ],
    onChange: noop,
    onRemove: noop,
  },
  /** No amount set: no bar. */
  noAmount: {
    title: "Wedding",
    progress: null,
    percent: null,
    lines: ["Set an amount to see how long it could take."],
    onChange: noop,
    onRemove: noop,
  },
  /** Offline: read-only. */
  offline: {
    title: "Holiday",
    progress: "£1,200 of £3,000 saved.",
    percent: 40,
    lines: ["Estimated time to reach it: 9 months, around September 2027."],
    accountName: "Easy access savings",
  },
} satisfies Record<string, GoalCardProps>;
