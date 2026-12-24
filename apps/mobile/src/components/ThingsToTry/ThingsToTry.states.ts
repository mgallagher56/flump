import type { ThingsToTryProps } from "./ThingsToTry";

const noop = () => undefined;

export const thingsToTryStates = {
  plus: { plusOn: true, onOpen: noop },
  beforePlus: { plusOn: false, onOpen: noop },
} satisfies Record<string, ThingsToTryProps>;
