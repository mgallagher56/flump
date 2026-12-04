import { cva } from "@repo/ui/styled-system/css";

/** Spans the Profile tab's grid and sits at its start, so the card keeps its own width. */
export const motionSection = cva({
  base: {
    gridColumn: "1 / -1",
    justifySelf: "start",
    alignSelf: "flex-start",
    minWidth: 0,
    maxWidth: "100%",
  },
});

/**
 * The heading beside the switch, sized to its content (prototype: 14px by 18px, at most 640px;
 * `2xl`, 672px, is the nearest sizes token). On phones the heading sits above the switch.
 */
export const motionCard = cva({
  base: {
    display: "inline-grid",
    gridTemplateColumns: "auto auto",
    alignItems: "center",
    columnGap: "6",
    width: "auto",
    maxWidth: "2xl",
    py: "3.5",
    px: "4.5",
    // The card stacks below the `sm` breakpoint: the heading drops above the switch.
    smDown: { gridTemplateColumns: "minmax(0, 1fr)", rowGap: "2" },
  },
});

export const motionHeading = cva({
  base: {
    margin: 0,
    textStyle: "label.md",
    color: "text.primary",
  },
});
