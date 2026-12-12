import { cloneElement, createElement } from "react";
import { Card } from "../Card/Card";
import { Text } from "../Text/Text";
import { PageGrid } from "./PageGrid";
import type { PageGridProps } from "./PageGrid";

// A .ts file (the native file set), so the elements are made without JSX. The card fills its cell
// (`FILL`), so the cards in a row end on one line.
const FILL = { flexGrow: 1 } as const;
const card = (title: string, words: string) =>
  // cloneElement takes the card's own props apart from its children, which go in as arguments.
  cloneElement(
    createElement(
      Card,
      null,
      createElement(Text, { textStyle: "heading.sm" }, title),
      createElement(Text, { color: "secondary" }, words),
    ),
    { key: title, testID: `card-${title}`, style: FILL },
  );

const cards = (count: number, from = 1) =>
  Array.from({ length: count }, (_, i) =>
    card(
      `Card ${from + i}`,
      i % 2 === 0 ? "A short line." : "A longer line that wraps, so the cards in its row match it.",
    ),
  );

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const pageGridStates = {
  /** Four cards: two rows of two on a wide page. */
  twoAcross: { children: cards(4) },
  /** Three cards: the last runs the whole row (web's odd rule). */
  oddLast: { children: cards(3) },
  /** Three cards with the odd rule off: the last keeps a cell's width. */
  oddLastKept: { children: cards(3), oddLastSpans: false },
  /** Web's goal list: 12 apart both ways, an odd last card keeping a cell's width. */
  closeGap: { children: cards(3), gap: "3", oddLastSpans: false },
  /** Six cards, up to three across from 1024. */
  threeAcross: { children: cards(6), maxColumns: 3 },
  /** A full-width card between two rows. */
  withFullItem: {
    children: [
      ...cards(2),
      cloneElement(
        createElement(PageGrid.Item, null, card("Full width", "This card runs the whole row.")),
        { key: "full", span: "full", testID: "full-item" },
      ),
      ...cards(2, 3),
    ],
  },
} satisfies Record<string, PageGridProps>;
