import { cva } from "@repo/ui/styled-system/css";

/** The card's parts, stacked. */
export const hoursLogBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

export const hoursLogSummary = cva({
  base: {
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
  },
});

/** The add form: fields side by side where there is room, then the button. */
export const hoursLogForm = cva({
  base: {
    display: "grid",
    gap: "4",
    gridTemplateColumns: { base: "1fr", md: "repeat(2, minmax(0, 1fr))" },
    alignItems: "end",
  },
});

/** The week or month switch takes the form's full width. */
export const hoursLogKindRow = cva({
  base: { gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: "2" },
});

export const hoursLogKindLabel = cva({
  base: { textStyle: "body.sm", fontWeight: "medium", color: "text.primary", margin: 0 },
});

export const hoursLogActions = cva({
  base: { gridColumn: "1 / -1", display: "flex", gap: "2" },
});

/** "Hours logged." or "Hours removed.", as the paid-off-by month's status line. */
export const hoursLogStatus = cva({
  base: {
    display: "block",
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
  },
});

export const hoursLogList = cva({
  base: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" },
});

export const hoursLogRow = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
    paddingBlock: "2",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: "0" },
  },
});

export const hoursLogRowText = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "2",
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const hoursLogRowHours = cva({
  base: { color: "text.muted", fontVariantNumeric: "tabular-nums" },
});

export const numericField = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});
