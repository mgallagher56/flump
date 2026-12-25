import type { SetupStubProps } from "./SetupStub";

export const setupStubStates = {
  full: { children: null },
  compact: { compact: true, children: null },
} satisfies Record<string, SetupStubProps>;
