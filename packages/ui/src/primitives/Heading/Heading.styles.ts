import { cva } from "../../../styled-system/css";
import { textColorVariants } from "../Text/Text.styles";

export const headingRecipe = cva({
  base: { margin: 0, textWrap: "balance" },
  variants: {
    size: {
      display: { textStyle: "display" },
      xl: { textStyle: "heading.xl" },
      lg: { textStyle: "heading.lg" },
      md: { textStyle: "heading.md" },
      sm: { textStyle: "heading.sm" },
      // A heading that sits under a card or frame title in the same block (owner, 20 Dec 2026).
      xs: { textStyle: "label.md", fontWeight: "semibold" },
    },
    color: textColorVariants,
    tabular: { true: { fontVariantNumeric: "tabular-nums" } },
  },
  defaultVariants: { size: "lg", color: "primary" },
});
