import { cva } from "@repo/ui/styled-system/css";

export const signUpForm = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "4" },
});

export const signUpField = cva({ base: { width: "100%" } });

export const signUpHint = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const signUpLink = cva({
  base: {
    color: "primary",
    textDecoration: "underline",
    textUnderlineOffset: "2px",
    _hover: { color: "primary.emphasis" },
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});

export const sentLines = cva({ base: { display: "flex", flexDirection: "column", gap: "3" } });
