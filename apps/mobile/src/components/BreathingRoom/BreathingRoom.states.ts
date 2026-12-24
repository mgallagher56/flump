import type { BreathingRoomProps } from "./BreathingRoom";

/** The renter persona: £8,200 easy access savings over £1,615 of essentials a month. */
const renter: BreathingRoomProps = {
  figure: { months: 5.08, liquidCash: 8200, monthlyEssentials: 1615 },
  onViewSavings: () => undefined,
  onEditChoices: () => undefined,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const breathingRoomStates = {
  renter,
  notSet: { ...renter, figure: null, onEditChoices: undefined },
  offline: { ...renter, onEditChoices: undefined },
} satisfies Record<string, BreathingRoomProps>;
