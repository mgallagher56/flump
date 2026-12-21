import { cva } from "@repo/ui/styled-system/css";

/** The dialog's body: the intro, the rows, the add button and any alert, stacked. */
export const body = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

/** The intro names the mortgage's rate, so its figures are tabular. */
export const intro = cva({
  base: {
    margin: 0,
    textStyle: "body.md",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

/** The rows, one per rate, as a plain list. */
export const rows = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
});

/**
 * One rate: the rate, its first day and its last day, then the remove button. One column on a
 * phone; the three fields side by side from `sm`, the button level with the fields' boxes.
 */
export const row = cva({
  base: {
    display: "grid",
    gridTemplateColumns: {
      base: "minmax(0, 1fr)",
      sm: "minmax(0, 0.8fr) minmax(0, 1fr) minmax(0, 1fr) auto",
    },
    gap: "3",
    alignItems: "end",
    paddingBottom: "4",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    "& > *": { minWidth: 0 },
  },
});

/** The remove button's cell: at the row's end on a phone, beside the fields from `sm`. */
export const removeCell = cva({
  base: { display: "flex", justifyContent: "flex-end" },
});

export const addRow = cva({
  base: { display: "flex", justifyContent: "flex-start" },
});
