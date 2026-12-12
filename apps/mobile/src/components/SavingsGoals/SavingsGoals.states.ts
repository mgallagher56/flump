import type { AccountGoalWrites, AppGoal } from "../../data/accountGoals";
import type { GoalItem, SavingsGoalsProps } from "./SavingsGoals";

const saved = { status: "saved" } as const;
/** Writes that always land, for the gallery. */
const landingWrites: AccountGoalWrites = {
  add: async () => saved,
  update: async () => saved,
  remove: async () => saved,
};

let keys = 0;
const makeKey = () => `goal-key-${++keys}`;

const holidayRecord: AppGoal = {
  id: "g1",
  accountId: "easy",
  label: "Holiday",
  targetAmount: 3000,
  targetDate: "2027-08-01",
  updatedAt: "2026-12-10T10:00:00.000Z",
};

const records: Array<AppGoal> = [
  holidayRecord,
  {
    id: "g2",
    accountId: "isa",
    label: null,
    targetAmount: 1500,
    targetDate: null,
    updatedAt: "2026-12-10T10:00:00.000Z",
  },
];

const holiday: GoalItem = {
  id: "g1",
  title: "Holiday",
  progress: "£1,200 of £3,000 saved.",
  percent: 40,
  lines: [
    "Estimated time to reach it: 9 months, around September 2027.",
    "You set this for August 2027.",
    "Spent today, it would leave your savings at £7,600.",
  ],
  accountId: "easy",
  accountName: "Easy access savings",
};

const items: Array<GoalItem> = [
  holiday,
  {
    id: "g2",
    title: "Goal",
    progress: "£1,500 of £1,500 saved.",
    percent: 100,
    lines: ["The account already holds this amount."],
    accountId: "isa",
    accountName: "Cash ISA",
  },
];

const easy = { id: "easy", name: "Easy access savings" };
const accounts = [easy, { id: "isa", name: "Cash ISA" }];

const base = { records, accounts, writes: landingWrites, makeKey, onOpenAccount: () => {} };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const savingsGoalsStates = {
  /** Two goals on the Savings screen, with the line for both spent. */
  two: {
    ...base,
    status: "ready",
    items,
    summary: "With every goal spent today, your savings would be £5,100.",
  },
  /** Three goals: two across on a wide page, the third keeping a cell's width (web's list). */
  three: {
    ...base,
    status: "ready",
    items: [
      ...items,
      { ...holiday, id: "g3", title: "New car", progress: "£400 of £8,000 saved.", percent: 5 },
    ],
  },
  /** No goals yet: the sentence and "Add a goal". */
  empty: { ...base, status: "ready", items: [], records: [] },
  /** The goals could not be read. */
  error: { ...base, status: "error", items: [], records: [], onRetry: () => {} },
  /** Offline with none read: a line, no add. */
  offline: { ...base, status: "offline", items: [], records: [], offline: true },
  /** An account screen: one goal, the account known, no account line. */
  onAccount: {
    ...base,
    status: "ready",
    items: [{ ...holiday, accountName: undefined }],
    records: [holidayRecord],
    accounts: [easy],
  },
  /** An old goal on a current account: web's summary line, no heading and no add. */
  legacy: {
    ...base,
    status: "ready",
    legacy: true,
    items: [
      {
        ...holiday,
        accountName: undefined,
        progress: null,
        percent: null,
        lines: ["Goal: £3,000 in this account by August 2027."],
      },
    ],
    records: [holidayRecord],
    accounts: [],
  },
} satisfies Record<string, SavingsGoalsProps>;
