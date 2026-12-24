import type { NetWorthSwitchesProps } from "./NetWorthSwitches";

const base = {
  profile: { netWorthCountsProperty: true },
  saves: {
    pending: {},
    busy: new Set<never>(),
    errors: {},
    toast: null,
    clearToast: () => {},
    save: () => Promise.resolve(true),
  },
} satisfies Omit<NetWorthSwitchesProps, "choices">;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const netWorthSwitchesStates = {
  all: { ...base, choices: { property: true, studentLoan: true, pension: true } },
  one: { ...base, choices: { property: false, studentLoan: false, pension: true } },
} satisfies Record<string, NetWorthSwitchesProps>;
