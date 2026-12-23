import { cva } from "@repo/ui/styled-system/css";

/**
 * No extra space above the footer: each page already ends in its own padded section. Its column is
 * the bands' own (72rem inside a 16px gutter), as the header's is, so the header, the page and the
 * footer share one left edge (design review, 22 Dec 2026). Product, about three times as long as
 * the other lists, runs in two columns from `md`.
 *
 * Midnight and Mint (owner, 24 Nov 2026): the footer is the dark `surface.contrast` band. The shared
 * footer's text, links and rules are made for a light page, so every text colour inside it is
 * text.onContrast (above 4.5:1 on the charcoal in both themes), the focus ring is text.onContrast
 * and the rules are a faint line of the same colour.
 */
export const footerSpacing = cva({
  base: {
    // Opened from the phone app: no way on to the prices (utils/appView.ts).
    "html[data-app-view] &": { display: "none" },
    mt: "0",
    backgroundColor: "surface.contrast",
    // In dark the footer is only 1.05:1 off the canvas, so a border.section top edge marks it.
    borderTopWidth: { base: "0", _dark: "1px", _systemDark: "1px" },
    borderTopStyle: "solid",
    borderTopColor: "border.section",
    "& h2, & h3, & p, & span, & a": { color: "text.onContrast" },
    "& a:hover": { color: "text.onContrast", textDecoration: "underline" },
    "& a:focus-visible": { outlineColor: "text.onContrast" },
    "& div": {
      borderColor: "color-mix(in srgb, token(colors.text.onContrast) 20%, transparent)",
    },
    paddingInline: "4",
    "& > div": { maxWidth: "6xl" },
    md: {
      "& > div > div:first-child": { gridTemplateColumns: "1.6fr 2fr" },
      "& nav:first-of-type ul": { display: "block", columnCount: 2, columnGap: "8" },
      "& nav:first-of-type li": { breakInside: "avoid", pb: "10px" },
    },
    // The column heading sits as far from its first link as the links sit from each other.
    "& nav h3": { mb: "3" },
  },
});

export const footerBottom = cva({ base: { display: "grid", gap: "4" } });

/** The stores' trademark credit: the smallest, quietest line in the footer. */
export const footerTrademarks = cva({
  base: { margin: "0", maxWidth: "48rem", fontSize: "xs", lineHeight: "normal" },
});

export const footerBottomRow = cva({
  base: { display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "4" },
});

/**
 * The company line. While its details are placeholders (known #13) it reads as ordinary quiet
 * footer text: the launch guard, not styling, stops a placeholder reaching production.
 */
export const footerCompanyLine = cva({
  base: { color: "text.onContrast" },
});
