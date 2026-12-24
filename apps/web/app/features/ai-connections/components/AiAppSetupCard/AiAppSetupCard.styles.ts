import { cva } from "@repo/ui/styled-system/css";

/** The address, or a step's own text, with its Copy button. */
export const copyRow = cva({
  base: {
    display: "flex",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: "2",
    minWidth: 0,
    "& code": {
      flex: "0 1 auto",
      minWidth: 0,
      fontFamily: "mono",
      textStyle: "body.sm",
      color: "text.primary",
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
  },
});

export const picker = cva({ base: { width: "100%", maxWidth: { sm: "sm" } } });

export const line = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

export const stepList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    margin: 0,
    paddingInlineStart: "5",
    listStyleType: "decimal",
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
    "& > li > div": { marginTop: "2" },
  },
});

export const boxes = cva({
  base: { display: "flex", flexDirection: "column", gap: "3", minWidth: 0 },
});

export const boxesTitle = cva({
  base: { margin: 0, textStyle: "label.md", color: "text.primary" },
});

/** Each box's name beside what goes in it, stacked on a phone. */
export const boxList = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", sm: "minmax(0, 1fr) minmax(0, 2fr)" },
    columnGap: "4",
    rowGap: { base: "1", sm: "3" },
    margin: 0,
    textStyle: "body.sm",
    "& dt": { color: "text.secondary" },
    "& dd": { margin: 0, color: "text.primary", minWidth: 0, marginBottom: { base: "2", sm: "0" } },
  },
});

export const plainList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    margin: 0,
    paddingInlineStart: "5",
    listStyleType: "disc",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});
