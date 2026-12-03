import { cva } from "@repo/ui/styled-system/css";

export const motionSection = cva({
  base: {
    gridColumn: "1 / -1",
    minWidth: 0,
  },
});

export const motionCard = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "4",
    _highContrast: {
      borderColor: "CanvasText",
    },
  },
});

export const motionIdentity = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "3",
    minWidth: 0,
  },
});

export const motionText = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "0.5",
    minWidth: 0,
  },
});

export const motionHeading = cva({
  base: {
    margin: 0,
    textStyle: "heading.sm",
    color: "text.primary",
  },
});

export const motionLead = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
  },
});
