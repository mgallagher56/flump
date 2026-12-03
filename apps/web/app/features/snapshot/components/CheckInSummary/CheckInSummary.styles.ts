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

/** Net worth: the label, the summary's largest figure, then the change against last month. */
export const netWorthBlock = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "1",
    minWidth: 0,
    padding: "5",
    borderRadius: "xl",
    bg: "surface.hero",
    _dark: { bg: "surface.overlay" },
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "primary.border",
    _highContrast: {
      bg: "Canvas",
      borderColor: "CanvasText",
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

export const briefBlock = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    padding: "4",
    borderRadius: "lg",
    bg: "material.paper.fill",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "material.paper.edge",
    _highContrast: {
      bg: "Canvas",
      borderColor: "CanvasText",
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
