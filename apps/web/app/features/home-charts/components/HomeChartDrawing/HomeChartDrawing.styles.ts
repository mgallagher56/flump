import { cva } from "@repo/ui/styled-system/css";

/** The drawing, with its list under it or beside it. */
export const drawingLayout = cva({
  base: { display: "flex", minWidth: 0, width: "100%", fontVariantNumeric: "tabular-nums" },
  variants: {
    beside: {
      true: { flexDirection: "row", alignItems: "center", gap: "6" },
      false: { flexDirection: "column", gap: "3" },
    },
  },
});

export const drawingSvg = cva({
  base: { display: "block", flexShrink: 0, maxWidth: "100%", overflow: "visible" },
});

/** The tooltip never takes the pointer from the drawing under it. */
export const drawingTooltip = cva({
  base: { overflow: "visible", pointerEvents: "none" },
});

export const drawingRows = cva({
  base: { flex: "1 1 auto", listStyle: "none", margin: 0, minWidth: 0, padding: 0 },
});

export const drawingRow = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "2",
    minWidth: 0,
    py: "1.5",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    textStyle: "body.sm",
    color: "text.primary",
    _last: { borderBottomWidth: "0" },
  },
});

export const drawingRowLabel = cva({
  base: { flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" },
});

export const drawingRowDetail = cva({
  base: { flexShrink: 0, fontWeight: "semibold", fontVariantNumeric: "tabular-nums" },
});

export const drawingKey = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    columnGap: "4",
    rowGap: "1",
    listStyle: "none",
    margin: 0,
    mt: "2",
    padding: 0,
    textStyle: "body.sm",
    color: "text.secondary",
  },
});

export const drawingKeyItem = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1.5",
    fontVariantNumeric: "tabular-nums",
  },
});

export const swatchSvg = cva({ base: { display: "block", flexShrink: 0 } });
