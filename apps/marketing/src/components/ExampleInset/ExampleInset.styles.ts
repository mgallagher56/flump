import { css } from "@repo/ui/styled-system/css";

export const inset = css({
  bg: "color-mix(in oklab, {colors.text.primary} 5%, transparent)",
  borderRadius: "xl",
  p: "clamp(14px, 1.6vw, 20px)",
  color: "text.primary",
  minWidth: 0,
});
