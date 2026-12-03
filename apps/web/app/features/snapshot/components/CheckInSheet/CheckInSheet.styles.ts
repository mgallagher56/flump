import { cva } from "@repo/ui/styled-system/css";

export const checkInIntro = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

/**
 * The picture under the first step. On a phone the sheet rises from the bottom as tall as its
 * content, so this area's height sets where the sheet's top edge, title, Keep button and step
 * counter sit.
 */
export const checkInScene = cva({
  base: {
    position: "relative",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
    maxWidth: "360px",
    marginInline: "auto",
  },
});

/**
 * The picture itself. On a 320px phone the sheet leaves 278px (20px padding and a 1px border each
 * side), 2px under the document picture's 280px floor, so it takes its room up to 280px as the
 * prototype does (`width: min(280px, 100%)`). At 278px the smallest text is still 12.05px. Its box
 * keeps the approved prototype's proportions (a 300 by 228 unit calendar; today's is 220 units
 * tall), so the area is exactly as tall as the prototype's at any width and the shorter calendar
 * starts at its top, straight under the buttons.
 */
export const checkInPicture = cva({
  base: {
    display: "block",
    width: "min(280px, 100%)",
    aspectRatio: "300 / 228",
    minWidth: 0,
    "& > svg": { minWidth: 0 },
  },
});

export const checkInOrbLeft = cva({
  base: {
    position: "absolute",
    left: "2",
    top: "2",
    pointerEvents: "none",
  },
});

export const checkInOrbRight = cva({
  base: {
    position: "absolute",
    right: "3",
    bottom: "2",
    pointerEvents: "none",
  },
});

export const monthPicker = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr 1fr", sm: "2fr 1fr" },
    gap: "12px",
    paddingBottom: "16px",
    marginBottom: "4px",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
  },
});

/** "October 2026 already has balances…": under both pickers, across the full width. */
export const monthNote = cva({
  base: {
    gridColumn: "1 / -1",
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    // Empty, it is visually hidden (out of the grid, so no gap) but stays in the accessibility
    // tree, so a screen reader hears the note when it arrives.
    _empty: { srOnly: true },
  },
});

export const accountList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
  },
});

export const accountRow = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", sm: "minmax(0, 1fr) 13rem" },
    alignItems: { base: "stretch", sm: "center" },
    gap: { base: "8px", sm: "16px" },
    py: "12px",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: 0 },
  },
});

export const accountName = cva({
  base: { margin: 0, textStyle: "label.md", color: "text.primary" },
});

export const accountStatus = cva({
  base: {
    margin: 0,
    marginTop: "2px",
    textStyle: "body.sm",
    color: "text.muted",
    fontVariantNumeric: "tabular-nums",
  },
});

export const connectedValue = cva({
  base: {
    margin: 0,
    textStyle: "numeric.md",
    color: "text.primary",
    textAlign: { base: "start", sm: "end" },
    fontVariantNumeric: "tabular-nums",
  },
});

export const summaryLine = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const footerRow = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column-reverse", sm: "row" },
    justifyContent: "flex-end",
    gap: "8px",
    width: "100%",
  },
});

/** The one-press keep: a quiet secondary button above the accounts, left aligned. */
export const keepRow = cva({
  base: { display: "flex", justifyContent: "flex-start" },
});

/** "6 balances kept as they are…": quiet, and takes no room while it says nothing. */
export const keptStatus = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    // Visually hidden while empty, never display none: the live region stays in the tree.
    _empty: { srOnly: true },
  },
});
