import { DEBT_METHODS_EXAMPLE_DEBTS, newDebtRow } from "@flump/finance-engine/calculators";
import type { DebtRowsEditorProps } from "./DebtRowsEditor";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const debtRowsEditorStates = {
  /** Web's two starting examples: a credit card and a personal loan. */
  examples: { rows: DEBT_METHODS_EXAMPLE_DEBTS, onRowsChange: noop },
  /** One debt: no Remove. */
  one: { rows: DEBT_METHODS_EXAMPLE_DEBTS.slice(0, 1), onRowsChange: noop },
  /** Six debts, the most: no "Add a debt". */
  six: {
    rows: [...DEBT_METHODS_EXAMPLE_DEBTS, ...["d3", "d4", "d5", "d6"].map(newDebtRow)],
    onRowsChange: noop,
  },
} satisfies Record<string, DebtRowsEditorProps>;
