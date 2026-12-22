import { cva } from "@repo/ui/styled-system/css";

export const form = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    marginTop: "4",
    // Never wider than the dialog, whatever a field's own width (P79).
    minWidth: 0,
    maxWidth: "100%",
    // No form-wide tabular-nums: Inter's tnum widens the hyphen ("Self - employed"). The amount
    // and date inputs carry their own tabular figures (R2-8).
  },
});

/**
 * Category and notes, under the quiet "Category and notes" toggle. The drawer body sets tabular-nums
 * for schedules; these are words, so reset it and keep hyphens narrow (R2-8).
 */
export const moreDetails = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    paddingTop: "3",
    fontVariantNumeric: "normal",
  },
});

export const fieldRow = cva({
  base: {
    display: "grid",
    // `minmax(0, 1fr)`, not `1fr`: a bare `1fr` grows to a field's min-content width (the date
    // picker's), which pushed the dialog past a 320px screen (P79).
    gridTemplateColumns: { base: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
    gap: "4",
    minWidth: 0,
    "& > *": { minWidth: 0 },
  },
});

/** "Design work added. Add the next record.": a plain statement, no colour or tone. */
export const savedLine = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0, _empty: { display: "none" } },
});

/** A failed save, inside the dialog. */

export const saveErrorText = cva({
  base: { textStyle: "body.sm", color: "text.primary", margin: 0 },
});

/** "Add and start another", at the end of the form above the button bar. */
export const anotherRow = cva({
  base: { display: "flex", justifyContent: "flex-end" },
});
