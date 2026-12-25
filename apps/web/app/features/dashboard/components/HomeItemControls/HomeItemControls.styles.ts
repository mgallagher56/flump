import { cva } from "@repo/ui/styled-system/css";

/** The controls on the top edge of a card or chart, put away while it is dragged. */
export const itemControls = cva({
  base: {
    position: "absolute",
    // Half above the card, so that they cover none of its words.
    insetInlineEnd: "2",
    top: "-5",
    // Under a card being dragged over it.
    zIndex: "1",
    display: "flex",
    borderRadius: "full",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "surface.card",
  },
  variants: { isDragged: { true: { visibility: "hidden" } } },
});

/** A finger on the handle moves the card, where anywhere else it scrolls the page. */
export const itemHandle = cva({ base: { cursor: "grab", touchAction: "none" } });
