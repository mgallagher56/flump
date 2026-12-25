import { cva } from "../../../styled-system/css";

/** The padding of a card, kept by rows that run to its edges; 16px on a phone. */
const CARD_INSET = { base: "4", md: "density.cardPad" };

export const dataListRecipe = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
  },
});

export const dataListRow = cva({
  base: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "16px",
    paddingBlock: "14px",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    "&:last-child": { borderBottomWidth: "0" },
    _focusVisible: {
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
  variants: {
    /** A row in a list that runs to its card's edges, whether or not it opens anything. */
    inset: { true: { paddingInline: CARD_INSET } },
    /** Rows that end in a button: the label and the figure share one centre line. */
    centred: { true: { alignItems: "center" } },
    /**
     * The row that sums the rows above it (take-home pay under its deductions): a stronger line on
     * top, drawn over the previous row's hairline so the two never stack, with a semibold label and
     * figure (see `dataListLabel` and `dataListValue`).
     */
    total: {
      true: {
        marginBlockStart: "-1px",
        borderTopWidth: "1px",
        borderTopStyle: "solid",
        borderTopColor: "border.strong",
      },
    },
    /**
     * A row that opens something, in a list that runs to its card's edges (`padding="none"`). Its
     * own padding is the card's (16px on a phone, where names need the room), so the words line
     * up with those in other cards. Hover, press and keyboard focus draw one rounded layer inset
     * 4px from the row's edges, so it never meets the card's corners and needs no clipping from
     * the card (which would cut off focus rings and popovers). The layer is `surface.hover`,
     * translucent, so the card's grain and sheen show through it.
     */
    interactive: {
      true: {
        position: "relative",
        isolation: "isolate",
        paddingInline: CARD_INSET,
        cursor: "pointer",
        _before: {
          content: '""',
          position: "absolute",
          inset: "4px",
          zIndex: "-1",
          borderRadius: "lg",
          pointerEvents: "none",
          _motionSafe: {
            transitionProperty: "background-color",
            transitionDuration: "fast",
            transitionTimingFunction: "standard",
          },
        },
        _canHover: {
          _hover: { _before: { backgroundColor: "surface.hover" } },
        },
        _active: { _before: { backgroundColor: "surface.hover" } },
        // A row focused by script (the first row revealed by "Show all") rings the same rounded
        // layer, never a square ring on the row. The row's link draws its own (dataListRowLink).
        _focusVisible: {
          outline: "none",
          _before: {
            outlineWidth: "2px",
            outlineStyle: "solid",
            outlineColor: "border.focusRing",
            outlineOffset: "0",
          },
        },
      },
    },
  },
});

/**
 * The link that opens an interactive row (DataList `interactive`): its `::after` stretches over the
 * whole row, so a click anywhere opens it, and keyboard focus draws the ring on that `::after`, 4px
 * in from the row on every side with the hover layer's corner, so the focused link carries its own
 * indicator. Mark the link `data-focus-managed` so the app's global ring stays off its text.
 */
export const dataListRowLink = cva({
  base: {
    outline: "none",
    "&::after": {
      content: '""',
      position: "absolute",
      inset: "0",
      zIndex: "0",
      // The layer's corner (lg) plus the 4px the ring sits in by.
      borderRadius: "xl",
    },
    _focusVisible: {
      "&::after": {
        outlineWidth: "2px",
        outlineStyle: "solid",
        outlineColor: "border.focusRing",
        outlineOffset: "-4px",
      },
    },
  },
});

export const dataListText = cva({
  base: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0, flex: "1 1 auto" },
});

export const dataListLabel = cva({
  base: { color: "text.primary", fontWeight: "medium", fontSize: "md", overflowWrap: "anywhere" },
  variants: { total: { true: { fontWeight: "semibold" } } },
});

export const dataListSecondary = cva({
  base: { color: "text.muted", fontSize: "sm", overflowWrap: "anywhere" },
});

export const dataListValue = cva({
  base: {
    flex: "none",
    // Long words wrap here before they squeeze the label to nothing.
    maxWidth: "70%",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "2px",
    textAlign: "end",
    fontVariantNumeric: "tabular-nums",
  },
  variants: { total: { true: { fontWeight: "semibold" } } },
});

/** The chevron that ends a row that opens something (`interactive`), centred on the row. */
export const dataListChevron = cva({
  base: {
    flex: "none",
    display: "inline-flex",
    alignSelf: "center",
    marginInlineStart: "-8px",
    color: "text.muted",
  },
});

export const dataListFooter = cva({
  base: { display: "flex", paddingBlockStart: "12px" },
  variants: {
    /** The list runs to its card's edges, so the button keeps the rows' side padding. */
    inset: { true: { paddingInline: CARD_INSET, paddingBlockEnd: "12px" } },
  },
});

export const dataListCount = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});
