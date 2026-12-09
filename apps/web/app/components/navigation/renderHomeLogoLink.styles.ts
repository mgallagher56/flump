import { cva } from "@repo/ui/styled-system/css";

/** The Flump name beside the logo, so the product is named in the header, drawer and footer. */
export const homeLogoName = cva({
  base: {
    ml: "2",
    textStyle: { base: "heading.sm", sm: "heading.md" },
    fontWeight: "bold",
    lineHeight: "tight",
    color: "text.primary",
  },
});
