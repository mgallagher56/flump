import type { PinFieldProps } from "./PinField";

export const pinFieldStates = {
  empty: { accessibilityLabel: "PIN", onComplete: () => {} },
} satisfies Record<string, PinFieldProps>;
