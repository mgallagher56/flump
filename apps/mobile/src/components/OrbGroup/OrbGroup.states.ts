import type { OrbGroupProps } from "./OrbGroup";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const orbGroupStates = {
  accounts: { area: "accounts" },
  budget: { area: "budget" },
  debt: { area: "debt" },
  home: { area: "home" },
  settings: { area: "settings" },
} satisfies Record<string, OrbGroupProps>;
