import type { PreviewRow } from "@flump/finance-engine/imports";
import type { ImportMonthRowProps } from "./ImportMonthRow";

const noop = () => {};

const NEW_MONTH: PreviewRow = {
  key: "saver:2026-10",
  ref: "saver",
  month: "2026-10",
  value: 4500,
  prior: null,
  priorSource: null,
  status: "new",
  needsTick: false,
};

const shared = { account: "Easy access saver", onToggle: noop };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const importMonthRowStates = {
  newMonth: { ...shared, row: NEW_MONTH, saved: true },
  leftOut: { ...shared, row: NEW_MONTH, saved: false },
  replaces: {
    ...shared,
    row: { ...NEW_MONTH, status: "overwrite", prior: 4480, priorSource: "agent" },
    saved: true,
  },
  unchanged: {
    ...shared,
    row: { ...NEW_MONTH, status: "unchanged", prior: 4500, priorSource: "manual" },
    saved: false,
  },
  saving: { ...shared, row: NEW_MONTH, saved: true, disabled: true },
} satisfies Record<string, ImportMonthRowProps>;
