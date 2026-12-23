import { createElement, Fragment } from "react";
import { Text } from "../Text/Text";
import type { CardProps } from "./Card";

// A .ts file (the native file set), so the element is made without JSX.
const body = (words: string) => createElement(Text, null, words);

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const cardStates = {
  default: { children: body("A card on the card surface.") },
  subtle: { children: body("A quieter block."), surface: "subtle" },
  sunken: { children: body("A sunken block."), surface: "sunken", elevation: "none" },
  compact: { children: body("Small padding."), padding: "sm" },
  roomy: { children: body("Large padding."), padding: "lg" },
  /** The redesign's kinds (spec 2.1); the gallery shows each in light and dark. */
  figure: { children: body("A headline figure's card."), variant: "figure", grain: "figure" },
  glass: { children: body("A section's card."), variant: "glass", grain: "standard" },
  plain: { children: body("A card with no grain."), grain: "none" },
  /** Edge-to-edge rows: the rows (and a pressed row's shade) are clipped to the card's corners. */
  rows: {
    children: createElement(
      Fragment,
      null,
      body("First row, against the top corners."),
      body("Last row, against the bottom."),
    ),
    padding: "none",
  },
  /** A grid's card, whose one row fills it however tall the grid makes it. */
  filled: { children: body("One row, the height of its card."), padding: "none", fillRows: true },
} satisfies Record<string, CardProps>;
