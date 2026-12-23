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
