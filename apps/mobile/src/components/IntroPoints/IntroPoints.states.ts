import { SECTION_INTRO_COPY, TOUR_AREA_COPY } from "@flump/api-contract";
import { SECTION_SWITCH_TILE, TOUR_AREA_VISUAL } from "../../illustrations/introVisuals";
import type { IntroPointsProps } from "./IntroPoints";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const introPointsStates = {
  /** A tour area screen: chip, heading and two points. */
  tourArea: {
    chip: { label: TOUR_AREA_COPY.budget.area, tile: TOUR_AREA_VISUAL.budget.tile },
    heading: TOUR_AREA_COPY.budget.heading,
    points: TOUR_AREA_COPY.budget.points,
    testID: "intro-points",
  },
  /** A section's first-visit intro: no chip, the sheet's title above it. */
  sectionIntro: {
    heading: SECTION_INTRO_COPY.tax.heading,
    points: SECTION_INTRO_COPY.tax.points,
    testID: "intro-points",
  },
  /** A page help, whose sheet title already says the heading. */
  hiddenHeading: {
    chip: { label: "Self Assessment", tile: SECTION_SWITCH_TILE.tax },
    heading: SECTION_INTRO_COPY.tax.heading,
    headingRole: "none",
    points: SECTION_INTRO_COPY.tax.points,
    testID: "intro-points",
  },
} satisfies Record<string, IntroPointsProps>;
