import { cva } from "@repo/ui/styled-system/css";

// The name needs about 70px. The phone top bar has room for it from 360px, the footer (logo plus its
// links) from 400px. In the top bar from navWide (1024px, the full inline nav) up to navRoomy
// (1280px) the links fill the row.
// The ranges do not overlap, so their order in the stylesheet does not matter.
const FROM_400 = "@media screen and (min-width: 25rem)";
const FROM_360_BELOW_NAV_WIDE = "@media screen and (min-width: 22.5rem) and (max-width: 63.998rem)";

/** The Flump name beside the logo, so the product is named in the header, drawer and footer. */
export const homeLogoName = cva({
  base: {
    ml: "2",
    textStyle: { base: "heading.sm", sm: "heading.md" },
    fontWeight: "bold",
    lineHeight: "tight",
    color: "text.primary",
  },
  variants: {
    place: {
      header: {
        display: { base: "none", [FROM_360_BELOW_NAV_WIDE]: "inline", _navRoomy: "inline" },
      },
      footer: { display: { base: "none", [FROM_400]: "inline" } },
    },
  },
  defaultVariants: { place: "header" },
});
