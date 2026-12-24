import { balancesByAccount, INITIAL_CHOICES, toggleAccount } from "@flump/finance-engine/imports";
import type { AccountRows, PreviewAccount, PreviewRow } from "@flump/finance-engine/imports";
import type { ImportAccountRowProps } from "./ImportAccountRow";

const noop = () => {};

const row = (month: string, value: number, over: Partial<PreviewRow> = {}): PreviewRow => ({
  key: `isa:${month}`,
  ref: "isa",
  month,
  value,
  prior: null,
  priorSource: null,
  status: "new",
  needsTick: false,
  ...over,
});

const ISA: PreviewAccount = {
  ref: "isa",
  name: "Stocks ISA",
  type: "Investment",
  mappedAccountId: null,
  suggestedAccountId: null,
};

const entryOf = (account: PreviewAccount, rows: Array<PreviewRow>): AccountRows => {
  const [entry] = balancesByAccount([account], rows);
  if (!entry) {
    throw new Error("An account always has its entry");
  }
  return entry;
};

const NEW_ROWS = [row("2026-08", 11_800), row("2026-09", 12_150), row("2026-10", 12_020)];
const CURRENT = { id: "a1", name: "Current account", type: "Current" };
const FUND = { id: "a2", name: "Index fund", type: "Investment" };

const shared = {
  entry: entryOf(ISA, NEW_ROWS),
  existing: [CURRENT],
  map: { isa: null },
  onMatch: noop,
  choices: INITIAL_CHOICES,
  onChoices: noop,
  open: false,
  onToggleOpen: noop,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const importAccountRowStates = {
  newAccount: shared,
  /** The person has an investment already, so the match is asked for at once. */
  sameTypeExists: { ...shared, existing: [CURRENT, FUND] },
  matched: { ...shared, existing: [CURRENT, FUND], map: { isa: "a2" } },
  someMonths: {
    ...shared,
    choices: { ...INITIAL_CHOICES, leftRows: new Set(["isa:2026-08"]) },
    open: true,
  },
  leftOut: { ...shared, choices: toggleAccount(NEW_ROWS, INITIAL_CHOICES, "isa", false) },
  noBalances: {
    ...shared,
    entry: entryOf({ ...ISA, details: { interestRate: 4.5, monthlyContribution: 200 } }, []),
  },
  nothingToSave: {
    ...shared,
    entry: entryOf(ISA, [row("2026-10", 12_020, { status: "unchanged", prior: 12_020 })]),
    map: { isa: "a2" },
    existing: [FUND],
  },
  saving: { ...shared, disabled: true },
} satisfies Record<string, ImportAccountRowProps>;
