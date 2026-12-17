import { SECTION_SWITCH_TILE } from "../../illustrations/introVisuals";
import type { IntroPictureProps } from "./IntroPicture";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const introPictureStates = {
  /** An arrow and its note under the scene. */
  pay: { area: "pay", testID: "intro-picture" },
  /** A toast over the scene's foot. */
  debt: { area: "debt", testID: "intro-picture" },
  /** The switches screen: one stamp per switch. */
  switches: {
    tiles: [
      SECTION_SWITCH_TILE.tax,
      SECTION_SWITCH_TILE.mortgage,
      SECTION_SWITCH_TILE.landlord,
      SECTION_SWITCH_TILE.invoicing,
    ],
    testID: "intro-picture",
  },
} satisfies Record<string, IntroPictureProps>;
