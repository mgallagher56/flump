import { cva } from "@repo/ui/styled-system/css";

export const summaryRoot = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const summaryScene = cva({
  base: {
    position: "relative",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
    maxWidth: "360px",
    marginInline: "auto",
    py: "1",
  },
});

/**
 * The picture itself. On a 320px phone the sheet leaves 278px (20px padding and a 1px border each
 * side), 2px under the document picture's 280px floor, so it gives the picture its room up to 280px
 * as the prototype does (`width: min(280px, 100%)`). At 278px the smallest text (13 of 300 grid
 * units) is still 12.05px, so the floor's purpose holds down to 277px. It settles once when
 * `data-settle` is set (motion allowed by the device and by Flump's own choice).
 */
export const summaryPicture = cva({
  base: {
    display: "block",
    width: "min(280px, 100%)",
    minWidth: 0,
    "& > svg": { minWidth: 0 },
    "&[data-settle]": {
      _motionSafe: {
        animationName: "sceneRise",
        animationDuration: "scene",
        animationTimingFunction: "settle",
        animationFillMode: "both",
      },
    },
  },
});

export const summaryOrbLeft = cva({
  base: {
    position: "absolute",
    left: "2",
    top: "2",
    pointerEvents: "none",
  },
});

export const summaryOrbRight = cva({
  base: {
    position: "absolute",
    right: "3",
    bottom: "2",
    pointerEvents: "none",
  },
});

export const summaryHeading = cva({
  base: {
    margin: 0,
    textAlign: "center",
    // Focus moves here by script for screen readers; a heading is not a control, so no ring.
    _focus: { outline: "none" },
    _focusVisible: { outline: "none" },
    textStyle: "heading.xl",
    color: "text.primary",
  },
});

export const changesSection = cva({
  base: {
    width: "100%",
    textAlign: "left",
  },
});

export const summarySubheading = cva({
  base: { margin: 0, marginBottom: "1", textStyle: "label.md", color: "text.primary" },
});

export const changesList = cva({
  base: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" },
});

export const changeRow = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
    py: "2",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: 0 },
  },
});

export const changeName = cva({
  base: { minWidth: 0, textStyle: "body.sm", color: "text.primary", overflowWrap: "anywhere" },
});

export const changeFigure = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "2",
    flexShrink: 0,
    textStyle: "numeric.sm",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

/**
 * Net worth: the label, the summary's largest figure, then the change against last month, on a
 * mint card, left-aligned as the prototype draws it (r4 section 9). The fill is surface.mintCard,
 * solid mint in light and the overlay step in Midnight, whose text pairs (text.primary and
 * text.secondary) are in the contrast matrix; the border is transparent so forced colours can draw it.
 */
export const netWorthBlock = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    textAlign: "left",
    gap: "1",
    width: "100%",
    minWidth: 0,
    py: "4",
    px: "4.5",
    borderRadius: "xl",
    bg: "surface.mintCard",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "transparent",
    boxShadow: "card",
    _highContrast: {
      bg: "Canvas",
      borderColor: "CanvasText",
      color: "CanvasText",
    },
  },
});

export const netWorthLabel = cva({
  base: { margin: 0, textStyle: "label.md", color: "text.secondary" },
});

export const netWorthFigure = cva({
  base: {
    margin: 0,
    textStyle: "numeric.kpi",
    fontFamily: "heading",
    fontWeight: "bold",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const netWorthChange = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const summaryLine = cva({
  base: {
    margin: 0,
    textStyle: "body.md",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

/** Month in brief on a paper slip, full width and left-aligned (prototype r4 section 9). */
export const briefBlock = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    width: "100%",
    textAlign: "left",
    py: "4",
    px: "4.5",
    borderRadius: "lg",
    bg: "material.paper.fill",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "material.paper.edge",
    boxShadow: "card",
    _highContrast: {
      bg: "Canvas",
      borderColor: "CanvasText",
      color: "CanvasText",
    },
  },
});

export const summaryActions = cva({
  base: {
    display: "flex",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
    "& > button": { minHeight: "11" },
  },
});
