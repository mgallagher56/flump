import { cva } from "@repo/ui/styled-system/css";

/**
 * 1 column, then 2 from md. The md grid has four tracks with each tile across two, so an odd last
 * tile sits centred at the same size as the rest rather than alone at the left edge, and never
 * stretches wide, which would read as a featured guide (advice boundary R4).
 */
export const learnGrid = cva({
  base: {
    listStyle: "none",
    padding: 0,
    margin: 0,
    display: "grid",
    gridTemplateColumns: { base: "1fr", md: "repeat(4, 1fr)" },
    gap: "6",
    "& > li": { gridColumn: { md: "span 2" } },
    "& > li:last-child:nth-child(odd)": { gridColumn: { md: "2 / span 2" } },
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
