import { cva } from "@repo/ui/styled-system/css";

/** The timer's card above the work log entries, as the page's other section cards. */
export const timerCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    p: "5",
    borderRadius: "xl",
    bg: "surface.card",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
  },
});

export const timerHeaderRow = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
  },
});

export const timerTitle = cva({
  base: { fontSize: "lg", fontWeight: "semibold", color: "text.primary" },
});

export const timerText = cva({
  base: { fontSize: "sm", color: "text.secondary" },
});

/** The running time, H:MM:SS, in tabular figures so the digits do not shift as they change. */
export const timerElapsed = cva({
  base: {
    fontSize: "2xl",
    fontWeight: "semibold",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const timerTask = cva({
  base: { fontSize: "md", color: "text.primary", overflowWrap: "anywhere" },
});

export const timerActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
});

/** The start dialog's fields, one under another. */
export const startForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});
