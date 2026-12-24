import type { HouseholdMatchProps } from "./HouseholdMatch";

const noop = () => undefined;
const joint = {
  ref: "11111111-1111-4111-8111-111111111111",
  name: "Joint current",
  type: "Current",
};

const base: HouseholdMatchProps = {
  accountName: "Bills account",
  offer: { choices: [{ ...joint, balance: 2120.5 }], matched: null, balance: null },
  onUse: noop,
  onMatch: noop,
};

/** Gallery and tests share these. */
export const householdMatchStates = {
  "not matched": base,
  "matched, with this month's balance": {
    ...base,
    offer: {
      choices: [{ ...joint, balance: 2120.5 }],
      matched: { ...joint, balance: 2120.5 },
      balance: 2120.5,
    },
  },
  "matched, no balance this month": {
    ...base,
    offer: {
      choices: [{ ...joint, balance: null }],
      matched: { ...joint, balance: null },
      balance: null,
    },
  },
  "match refused": { ...base, failure: "failed" },
  "not saved, nothing left to match": { ...base, offer: null, failure: "failed" },
} satisfies Record<string, HouseholdMatchProps>;
