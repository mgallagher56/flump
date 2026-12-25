import type { SpaceSwitchProps } from "./SpaceSwitch";

const noop = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const spaceSwitchStates = {
  personal: { current: "personal", businessName: "Acme Ltd", onSwitch: noop },
  business: { current: "business", businessName: "Acme Ltd", onSwitch: noop },
  compact: { current: "personal", businessName: "Acme Ltd", onSwitch: noop, compact: true },
  longName: {
    current: "business",
    businessName: "Northumberland landscape gardening and tree services",
    onSwitch: noop,
  },
} satisfies Record<string, SpaceSwitchProps>;
