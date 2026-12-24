import type { AccountMappingPanelProps } from "./AccountMappingPanel";

const noop = () => {};

const CURRENT = "11111111-1111-4111-8111-111111111111";
const SAVER = "22222222-2222-4222-8222-222222222222";

const ACCOUNTS = [
  {
    ref: "current",
    name: "Everyday current account",
    type: "Current",
    mappedAccountId: null,
    suggestedAccountId: CURRENT,
  },
  { ref: "isa", name: "Cash ISA", type: "Saving", mappedAccountId: null, suggestedAccountId: null },
] as const;

const EXISTING = [
  { id: CURRENT, name: "Everyday current account", type: "Current" },
  { id: SAVER, name: "Cash ISA", type: "Saving" },
] as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const accountMappingPanelStates = {
  suggested: {
    accounts: ACCOUNTS,
    existing: EXISTING,
    map: { current: CURRENT, isa: null },
    onChange: noop,
  },
  allNew: {
    accounts: ACCOUNTS,
    existing: EXISTING,
    map: { current: null, isa: null },
    onChange: noop,
  },
  newWithDetails: {
    accounts: ACCOUNTS.map((account) => ({
      ...account,
      details: { interestRate: 4.5, monthlyContribution: 250 },
    })),
    existing: EXISTING,
    map: { current: null, isa: null },
    onChange: noop,
  },
  disabled: {
    accounts: ACCOUNTS,
    existing: EXISTING,
    map: { current: CURRENT, isa: SAVER },
    onChange: noop,
    disabled: true,
  },
} satisfies Record<string, AccountMappingPanelProps>;
