import type { ChangeRow, ReviewGroup } from "@flump/finance-engine/imports";
import type { ChangeGroupRowProps } from "./ChangeGroupRow";

const noop = () => {};

const entry = (ref: string, title: string, date: string, amount: number): ChangeRow => ({
  ref,
  kind: "work_log",
  action: "add",
  status: "ready",
  possibleDuplicate: false,
  title,
  fields: [
    { name: "date", before: null, after: date, format: "date" },
    { name: "hoursWorked", before: null, after: amount / 40, format: "number" },
    { name: "amount", before: null, after: amount, format: "money" },
  ],
});

const ROWS = [
  entry("w1", "Website changes", "2026-10-05", 120),
  entry("w2", "Logo revisions", "2026-10-19", 200),
  entry("w3", "Client call", "2026-11-02", 40),
  entry("w4", "Copywriting", "2026-11-30", 160),
];

const WORK_LOG: ReviewGroup = {
  key: "work_log:",
  kind: "work_log",
  of: {},
  rows: ROWS,
  total: 520,
  amountFormat: "money",
  dates: {
    first: { name: "date", before: null, after: "2026-10-05", format: "date" },
    last: { name: "date", before: null, after: "2026-11-30", format: "date" },
  },
  largest: ROWS[1] ?? null,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const changeGroupRowStates = {
  allTicked: {
    group: WORK_LOG,
    ticked: new Set(["w1", "w2", "w3", "w4"]),
    onToggleAll: noop,
    open: false,
    onToggleOpen: noop,
  },
  someTicked: {
    group: WORK_LOG,
    ticked: new Set(["w1", "w3"]),
    onToggleAll: noop,
    open: true,
    onToggleOpen: noop,
  },
  noneTicked: {
    group: WORK_LOG,
    ticked: new Set<string>(),
    onToggleAll: noop,
    open: false,
    onToggleOpen: noop,
  },
  heldOpen: {
    group: WORK_LOG,
    ticked: new Set(["w1", "w2", "w3", "w4"]),
    onToggleAll: noop,
    open: true,
    disabled: true,
  },
} satisfies Record<string, ChangeGroupRowProps>;
