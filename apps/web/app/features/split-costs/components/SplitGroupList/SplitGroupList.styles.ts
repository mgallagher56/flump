import { cva } from "@repo/ui/styled-system/css";

export const groupLink = cva({
  base: {
    textStyle: "label.md",
    color: "text.primary",
    textDecoration: "none",
    overflowWrap: "anywhere",
    _hover: { color: "primary" },
    _focusVisible: { color: "primary" },
  },
});
