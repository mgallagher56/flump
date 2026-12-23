import { cva } from "@repo/ui/styled-system/css";

/**
 * Layout shared by the Profile page and the Settings tabs. Every section is a `PageSection` (E17 5A: icon tile,
 * title and one line) holding a `Card` with at most one action row; a destructive action sits in a
 * danger row with the `danger` button and a type-to-confirm dialog. Sections sit `page.section`
 * apart.
 */
export const tabStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "page.section", minWidth: 0 },
});

/**
 * Two columns of section cards from lg, so the tabs use the standard page width (R2-9) without
 * stretching a form across it.
 */
export const tabGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" },
    // Cards in a row share a height, so the two columns line up with even gaps.
    alignItems: "stretch",
    gap: "page.section",
    minWidth: 0,
  },
});

/**
 * Sections side by side from lg, with their headings on the same rows: each section takes two of
 * the grid's rows (heading, then content), so a description that wraps to a second line in one
 * column moves the rule and the card in the other column too. Each section would otherwise size its
 * heading alone. For a grid whose children are all `PageSection`s; used with the grid's own recipe.
 */
export const sharedHeadingRows = cva({
  base: {
    "& > section": {
      lg: {
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        gridTemplateRows: "subgrid",
        gridRow: "span 2",
        // The heading and its content keep PageSection's own gap, not the grid's.
        rowGap: "5",
      },
    },
    // A section given more rows, beside a stack of others, uses them all for its content.
    "& > section > :last-child": { lg: { gridRow: "2 / -1" } },
  },
});

/** The account email's label and the address itself, on Profile and on Settings, Security. */
export const accountLabel = cva({
  base: { textStyle: "label.sm", color: "text.muted", margin: 0 },
});

export const accountEmail = cva({
  base: { textStyle: "label.md", color: "text.primary", margin: 0, overflowWrap: "anywhere" },
});

/**
 * A card for one action (design review, 22 Dec 2026): the words on the left and the button on the
 * right, across the whole card, so it reads as a card and not as a frame around a button. Under
 * `sm` the button sits below its words.
 */
export const actionRow = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column", sm: "row" },
    alignItems: { base: "flex-start", sm: "center" },
    justifyContent: "space-between",
    columnGap: "6",
    rowGap: "3",
    "& > button": { flexShrink: 0 },
  },
});

export const actionWords = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const sectionCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const sectionLead = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: 0 },
});

export const fieldGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", md: "1fr 1fr" },
    gap: "4",
  },
});

export const statusText = cva({
  base: { textStyle: "body.sm", margin: 0, fontVariantNumeric: "tabular-nums" },
  variants: {
    tone: {
      positive: { color: "status.positive.text" },
      danger: { color: "status.danger.text" },
      muted: { color: "text.muted" },
    },
  },
  defaultVariants: { tone: "muted" },
});
