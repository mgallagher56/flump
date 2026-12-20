import { cva } from "@repo/ui/styled-system/css";

export const root = cva({
  base: { display: "flex", flexDirection: "column", gap: "6", minWidth: 0 },
});

/**
 * Your figures above the workings, one column: the panel sits in a dialog no wider than 640px, so
 * the page-width two fifths and three split would squeeze the workings' labels.
 */
export const paramsAndBreakdown = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0 },
});

export const cardBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

export const cardTitle = cva({
  base: { textStyle: "heading.sm", color: "text.primary", margin: 0 },
});

/** A failed save, as the page's own save failure line (TaxContainer's errorText). */
export const saveErrorText = cva({
  base: { textStyle: "body.sm", color: "text.primary", margin: 0 },
});

export const saveRow = cva({
  base: { display: "flex", justifyContent: "flex-end" },
});

export const list = cva({
  base: { display: "flex", flexDirection: "column", margin: 0 },
});

export const row = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: "4",
    py: "2",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    textStyle: "body.sm",
    fontVariantNumeric: "tabular-nums",
    "& dt": { color: "text.secondary" },
    "& dd": { margin: 0, color: "text.primary", fontWeight: "medium", textAlign: "right" },
  },
  variants: {
    emphasis: {
      none: {},
      subtotal: { "& dt, & dd": { color: "text.primary", fontWeight: "semibold" } },
      total: {
        borderBottomWidth: "0",
        borderTopWidth: "2px",
        borderTopStyle: "solid",
        borderTopColor: "border",
        pt: "3",
        "& dt, & dd": { color: "text.primary", fontWeight: "bold", textStyle: "body.md" },
      },
    },
    /**
     * The line that closes the income part of the workings ("Total income"): a strong 2px rule and
     * room under it, so the allowance and the tax lines read as a new part (Marc, 20 Dec 2026, A6).
     */
    closesIncome: {
      true: {
        borderBottomWidth: "2px",
        borderBottomColor: "border.strong",
        pb: "3",
        mb: "3",
      },
      false: {},
    },
  },
  defaultVariants: { emphasis: "none", closesIncome: false },
});

/** The one quiet line about the Personal Allowance taper (copy audit ruling 6). */
export const taperLine = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
