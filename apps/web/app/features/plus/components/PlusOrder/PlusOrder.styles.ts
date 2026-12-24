import { cva } from "@repo/ui/styled-system/css";

/** The button, and under it why it is off. */
export const checkoutAction = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "2" },
});

export const checkoutWhy = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

/** A plan's price beside its name. */
export const price = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});

/** The chosen plan's key terms, boxed, right above the tick box and the button. */
export const keyTerms = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    padding: "4",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    borderRadius: "md",
    backgroundColor: "surface.sunken",
  },
});

export const keyTermsHeading = cva({
  base: { textStyle: "label.md", color: "text.primary", margin: 0 },
});

export const keyTermsText = cva({
  base: {
    textStyle: "body.md",
    color: "text.primary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
