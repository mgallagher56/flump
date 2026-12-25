import { cva } from "@repo/ui/styled-system/css";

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
