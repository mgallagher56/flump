import type { ProviderMarkProps } from "./ProviderMark";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const providerMarkStates = {
  google: { provider: "google" },
  microsoft: { provider: "microsoft" },
  apple: { provider: "apple" },
} satisfies Record<string, ProviderMarkProps>;
