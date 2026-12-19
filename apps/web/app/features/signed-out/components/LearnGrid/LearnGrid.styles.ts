import { cva } from "@repo/ui/styled-system/css";

/** Six guides: 1 column, then 2 from md (three full rows), so no tile is orphaned. */
export const learnGrid = cva({
  base: {
    listStyle: "none",
    padding: 0,
    margin: 0,
    display: "grid",
    gridTemplateColumns: { base: "1fr", md: "repeat(2, 1fr)" },
    gap: "6",
  },
});

/** The whole tile is the link, with the focus ring on its corners. */
export const learnTileLink = cva({
  base: {
    display: "flex",
    height: "100%",
    textDecoration: "none",
    color: "inherit",
    borderRadius: "card",
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});

export const learnTileCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "12px", width: "100%" },
});

/** The same wrap rule as the calculator tiles: natural breaks, no orphaned last word. */
export const learnTileTitle = cva({ base: { textWrap: "pretty" } });

export const learnTileCta = cva({
  base: {
    marginTop: "auto",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    color: "primary",
    textStyle: "label.md",
  },
});
