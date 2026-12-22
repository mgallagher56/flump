import { cva } from "@repo/ui/styled-system/css";

export const visitCountSetting = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

export const visitCountStatus = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0, maxWidth: "xl" },
});

export const visitCountLink = cva({
  base: {
    alignSelf: "flex-start",
    textStyle: "body.sm",
    color: "primary",
    fontWeight: "semibold",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    _hover: { color: "primary.emphasis" },
  },
});
