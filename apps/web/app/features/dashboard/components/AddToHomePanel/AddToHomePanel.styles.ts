import { cva } from "@repo/ui/styled-system/css";

export const panelStack = cva({
  // Room above the chosen area, whose edge the panel would cut off.
  base: { display: "flex", flexDirection: "column", gap: "5", pt: "1" },
});

export const panelText = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

export const areaList = cva({ base: { display: "flex", flexWrap: "wrap", gap: "2" } });

export const kindSection = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

export const kindList = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "3",
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
});

/** One card or chart, the whole of it a button where it can be added or taken off. */
export const kindCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    height: "100%",
    minWidth: 0,
    width: "100%",
    p: "3",
    textAlign: "start",
    borderRadius: "lg",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "surface.card",
    color: "text.primary",
  },
  variants: {
    isButton: {
      true: {
        cursor: "pointer",
        _hover: { borderColor: "border.strong", backgroundColor: "surface.subtle" },
        _focusVisible: {
          outline: "2px solid",
          outlineColor: "border.focusRing",
          outlineOffset: "2px",
        },
      },
    },
  },
});

export const kindName = cva({
  base: { display: "flex", alignItems: "center", gap: "2", textStyle: "label.md" },
});

/** The person's own figure, as the card shows it. */
export const kindFigure = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "2",
    textStyle: "heading.sm",
  },
});

export const kindHint = cva({ base: { textStyle: "body.sm", color: "text.secondary" } });

export const kindBadge = cva({ base: { mt: "auto", pt: "1" } });
