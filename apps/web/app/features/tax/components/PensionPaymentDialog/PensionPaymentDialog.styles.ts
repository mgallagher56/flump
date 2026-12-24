import { cva } from "@repo/ui/styled-system/css";

export const form = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    marginTop: "4",
    minWidth: 0,
    maxWidth: "100%",
  },
});

export const fieldRow = cva({
  base: {
    display: "grid",
    // `minmax(0, 1fr)`, as in the record dialog: a date picker must not widen the form (P79).
    gridTemplateColumns: { base: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
    gap: "4",
    minWidth: 0,
    "& > *": { minWidth: 0 },
  },
});

/** The top-up as the amount is typed, and a failed save. */
export const line = cva({
  base: {
    textStyle: "body.sm",
    color: "text.primary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
    _empty: { display: "none" },
  },
});
