import { cva } from "@repo/ui/styled-system/css";

export const advertSetting = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "2",
    paddingBlockStart: "5",
    marginBlockStart: "5",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
  },
});

export const advertHeading = cva({
  base: { textStyle: "label.md", color: "text.primary", margin: 0 },
});

export const advertText = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0, maxWidth: "xl" },
});
