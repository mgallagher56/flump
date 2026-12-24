import { cva } from "@repo/ui/styled-system/css";

export const costForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

export const peopleGroup = cva({
  base: { border: "none", margin: 0, padding: 0, minWidth: 0 },
});

export const peopleLegend = cva({
  base: { textStyle: "label.md", color: "text.primary", padding: 0, marginBottom: "2" },
});

export const personLine = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
    minHeight: "density.control.lg",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    _first: { borderTopWidth: 0 },
  },
});

/** A person's tick box: a long name wraps rather than pushing the figure out. */
export const personName = cva({ base: { flex: "1 1 0", minWidth: 0, overflowWrap: "anywhere" } });

/**
 * The box round a percentage or an exact amount, which an input fills: wide enough for the figure,
 * never the whole row.
 */
export const personInput = cva({
  base: { flexShrink: 0 },
  variants: { kind: { percentage: { width: "24" }, exact: { width: "32" } } },
});

export const partFigure = cva({
  base: {
    textStyle: "body.md",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
  },
});

export const quietLine = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
