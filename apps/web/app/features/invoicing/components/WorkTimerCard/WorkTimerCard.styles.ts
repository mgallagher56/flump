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

/** Focusable (tabIndex -1) so focus lands here when the timer starts, stops or is discarded. */
export const timerTitle = cva({
  base: { textStyle: "heading.sm", color: "text.primary", _focusVisible: { outline: "none" } },
});

/** Notes under the timer; tabular figures for the dates they hold. */
export const timerText = cva({
  base: { textStyle: "body.sm", color: "text.secondary", fontVariantNumeric: "tabular-nums" },
});

/** The saved line: a live region kept in place, taking no room while it is empty. */
export const timerSaved = cva({
  base: { textStyle: "body.sm", color: "text.secondary", _empty: { srOnly: true } },
});

/** The running time, H:MM:SS, in tabular figures so the digits do not shift as they change. */
export const timerElapsed = cva({
  base: {
    textStyle: "numeric.lg",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const timerTask = cva({
  base: { textStyle: "body.md", color: "text.primary", overflowWrap: "anywhere" },
});

export const timerActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
});

/** The start dialog's fields, one under another. */
export const startForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});
