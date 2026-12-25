import { css, cva } from "@repo/ui/styled-system/css";

export const field = cva({
  variants: {
    size: {
      md: {},
      lg: { py: "1", px: "5", borderRadius: "xl", boxShadow: "sm", gap: "3" },
    },
  },
});

export const status = css({ margin: 0, mt: "3", textStyle: "body.sm", color: "text.secondary" });

export const topicsLink = css({
  color: "primary",
  fontWeight: "semibold",
  borderRadius: "sm",
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});

export const resultList = css({
  listStyle: "none",
  margin: 0,
  mt: "2",
  p: "2",
  display: "grid",
  gap: "1",
  textAlign: "start",
  backgroundColor: "surface.card",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border",
  borderRadius: "xl",
});

export const resultLink = css({
  display: "grid",
  gap: "1",
  px: "3",
  py: "2.5",
  borderRadius: "lg",
  textDecoration: "none",
  color: "text.primary",
  _hover: { backgroundColor: "surface.subtle" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "-2px" },
});

export const resultTitle = css({ fontWeight: "semibold", color: "primary" });

export const resultAnswer = css({ textStyle: "body.sm", color: "text.secondary" });
