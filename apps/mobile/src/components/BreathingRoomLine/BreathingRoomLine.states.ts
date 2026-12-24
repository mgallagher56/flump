import type { BreathingRoomLineProps } from "./BreathingRoomLine";

const base = { months: 33, onOpen: () => {} };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const breathingRoomLineStates = {
  known: base,
  underAMonth: { ...base, months: 0.4 },
  overTenYears: { ...base, months: 140 },
  unknown: { ...base, months: null },
} satisfies Record<string, BreathingRoomLineProps>;
