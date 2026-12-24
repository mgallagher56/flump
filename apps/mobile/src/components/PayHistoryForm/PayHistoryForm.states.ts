import { selectPayHistory } from "@flump/finance-engine/pay";
import type { PayHistoryRow } from "@flump/finance-engine/pay";
import { paid, THREE_SALARIES } from "../PayLineChart/PayLineChart.states";
import type { PayHistoryFormProps } from "./PayHistoryForm";

const noop = () => undefined;
const HELD = { kind: "salary", amount: 45_000 } as const;
const page = selectPayHistory(THREE_SALARIES, HELD, "2026-12");

const rowOf = (id: string): PayHistoryRow => {
  const row = page.rows.find((entry) => entry.id === id);
  if (!row) {
    throw new Error(`no row ${id}`);
  }
  return row;
};

const base = {
  page,
  thisMonth: "2026-12",
  ukRules: true,
  onSave: noop,
  onRemove: noop,
  onCancel: noop,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const payHistoryFormStates = {
  earlier: { ...base, target: "new" },
  /** The pay held now has no month, so it is asked for first. */
  monthNeeded: {
    ...base,
    target: "new",
    page: selectPayHistory([paid(null, 45_000, { current: true })], HELD, "2026-12"),
  },
  saved: { ...base, target: rowOf("41000") },
  current: { ...base, target: rowOf("45000") },
} satisfies Record<string, PayHistoryFormProps>;
