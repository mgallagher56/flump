import { cva } from "@repo/ui/styled-system/css";

/** The DataList inside its card: rows padded to the card edge, figures centred on the row. */
export const listInCard = cva({
  base: {
    // One row height whether or not a type line shows under the name.
    // DataList's interactive rows own the hover and focus (a rounded layer inset from the card's
    // edges).
    "& > ul > li": {
      alignItems: "center",
      minHeight: "72px",
      paddingInline: { base: "4", md: "density.cardPad" },
    },
    // "Show all" keeps the same inset, also under rows that open nothing.
    "& > div": {
      paddingInline: { base: "4", md: "density.cardPad" },
      paddingBlockEnd: { base: "4", md: "density.cardPad" },
    },
  },
});

export const accountCell = cva({
  base: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0 },
});

/** Name, then the type underneath when the name does not already say it. */
export const accountName = cva({
  base: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
});

export const accountLink = cva({
  base: { textStyle: "label.md", color: "text.primary", overflowWrap: "anywhere" },
  variants: {
    opens: {
      true: {
        // A list of account names reads as a list of links without an underline on every row.
        textDecoration: "none",
        textUnderlineOffset: "3px",
        borderRadius: "sm",
        // The row's hover layer is the cue; the name takes the link colour with it, no underline.
        // dataListRowLink stretches the link over the row and draws its focus ring there.
        _motionSafe: {
          transitionProperty: "color",
          transitionDuration: "fast",
          transitionTimingFunction: "standard",
        },
        _hover: { color: "primary" },
        _focusVisible: { color: "primary" },
      },
      false: {},
    },
  },
  defaultVariants: { opens: true },
});

export const accountDetail = cva({
  base: { textStyle: "body.sm", color: "text.secondary", fontVariantNumeric: "tabular-nums" },
});

/** A row's own link (`extra`), above the link that covers the row. */
export const accountExtraLink = cva({
  base: {
    position: "relative",
    zIndex: "1",
    textStyle: "body.sm",
    color: "primary",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    width: "fit-content",
    borderRadius: "sm",
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});

/** A row's button (`action`), above the link that covers the row. */
export const accountRowAction = cva({ base: { position: "relative", zIndex: "1" } });
