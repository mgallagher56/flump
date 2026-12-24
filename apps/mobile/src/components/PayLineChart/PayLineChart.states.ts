import { selectPayHistory } from "@flump/finance-engine/pay";
import type { SavedPayChange } from "@flump/finance-engine/pay";
import type { PayLineChartProps } from "./PayLineChart";

/** A saved change of pay for the gallery and the tests, with its amount as its id. */
export const paid = (
  startMonth: string | null,
  amount: number,
  over: Partial<SavedPayChange> = {},
): SavedPayChange => ({
  id: String(amount),
  kind: "salary",
  amount,
  startMonth,
  current: false,
  createdAt: "2026-12-01T09:00:00.000Z",
  updatedAt: "2026-12-01T09:00:00.000Z",
  ...over,
});

export const THREE_SALARIES = [
  paid("2022-04", 36_000),
  paid("2024-04", 41_000),
  paid("2026-04", 45_000, { current: true }),
];

const lineOf = (entries: Array<SavedPayChange>) => {
  const { line } = selectPayHistory(entries, entries.at(-1) ?? null, "2026-12");
  if (!line) {
    throw new Error("no line");
  }
  return line;
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const payLineChartStates = {
  threeSalaries: { line: lineOf(THREE_SALARIES) },
  lessThanBefore: {
    line: lineOf([paid("2024-04", 41_000), paid("2026-09", 32_000, { current: true })]),
  },
} satisfies Record<string, PayLineChartProps>;
