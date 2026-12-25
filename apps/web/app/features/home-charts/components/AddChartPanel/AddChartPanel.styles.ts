import { cva } from "@repo/ui/styled-system/css";

export const panelStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "5" },
});

export const panelText = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

export const areaSection = cva({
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

/** One kind of chart: its drawing, name and hint, the whole of it a button where it can be added. */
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
    pressable: {
      true: {
        cursor: "pointer",
        _hover: { borderColor: "border.strong", backgroundColor: "surface.subtle" },
        _focusVisible: {
          outline: "2px solid",
          outlineColor: "border.focusRing",
          outlineOffset: "2px",
        },
      },
      false: {},
    },
  },
});

export const kindPicture = cva({
  base: {
    display: "grid",
    placeItems: "center",
    height: "104px",
    mb: "1",
    p: "2",
    borderRadius: "md",
    backgroundColor: "surface.subtle",
    fontVariantNumeric: "tabular-nums",
  },
});

export const kindName = cva({ base: { textStyle: "label.md" } });

export const kindHint = cva({ base: { textStyle: "body.sm", color: "text.secondary" } });

export const kindBadge = cva({ base: { mt: "auto", pt: "1" } });
