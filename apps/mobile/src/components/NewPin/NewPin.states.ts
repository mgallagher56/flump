import type { NewPinProps } from "./NewPin";

export const newPinStates = {
  start: { onChosen: async () => true },
} satisfies Record<string, NewPinProps>;
