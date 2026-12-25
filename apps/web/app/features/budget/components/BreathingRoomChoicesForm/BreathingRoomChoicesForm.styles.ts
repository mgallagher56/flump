import { cva } from "@repo/ui/styled-system/css";

/** The dialog's body: the intro line, the three groups and any error, stacked. */
export const choicesBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "6", minWidth: 0 },
});

/** One group: its heading, a helper line and its controls. */
export const choicesGroup = cva({
  base: { display: "flex", flexDirection: "column", gap: "3", minWidth: 0 },
});

export const choicesHeading = cva({
  base: { margin: 0, textStyle: "heading.sm", color: "text.primary" },
});

export const choicesHelper = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

/** The controls of one group, with room between them. */
export const choicesList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    minWidth: 0,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
});

/** A row that cannot change here (housing, debt): its name, then why it always counts. */
export const fixedRow = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    minWidth: 0,
    textStyle: "body.md",
    color: "text.primary",
  },
});

/** A control's amount line: "Rent, £1,200 a month". Money is tabular. */
export const amountHint = cva({
  base: { fontVariantNumeric: "tabular-nums", color: "text.secondary" },
});
