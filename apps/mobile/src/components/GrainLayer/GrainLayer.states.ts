import type { GrainLayerProps } from "./GrainLayer";

/**
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories). The layer
 * fills its parent, so the gallery shows each inside a card-sized box (galleryEntries.ts).
 */
export const grainLayerStates = {
  standard: { strength: "standard" },
  figure: { strength: "figure" },
} satisfies Record<string, GrainLayerProps>;
