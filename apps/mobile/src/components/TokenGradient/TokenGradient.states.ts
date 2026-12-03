import type { TokenGradientProps } from "./TokenGradient";

/**
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories). The layer
 * fills its parent, so the gallery shows each inside a filled box (galleryEntries.ts).
 */
export const tokenGradientStates = {
  buttonPrimary: { name: "buttonPrimary", borderRadius: 16 },
  tabCurrent: { name: "tabCurrent", borderRadius: 9999 },
  stampDisc: { name: "stampDisc", borderRadius: 9999 },
} satisfies Record<string, TokenGradientProps>;
