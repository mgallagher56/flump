import type { SavedPayChange } from "@flump/finance-engine";

/** A saved change of pay for tests and stories, with its amount as its id. */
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

/** Three salaries, oldest first. */
export const THREE_SALARIES = [
  paid("2022-04", 36_000),
  paid("2024-04", 41_000),
  paid("2026-04", 45_000, { current: true }),
];
