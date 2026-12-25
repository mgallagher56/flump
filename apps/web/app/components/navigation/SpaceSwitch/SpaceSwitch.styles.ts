import { cva } from "@repo/ui/styled-system/css";

/**
 * The bar has no spare room at three widths, measured with every control a signed-in person has.
 * On a phone the switch takes the logo's place, and on the narrowest its icon, then at large text
 * its arrow, step aside (in rem against the bar, so large text counts as narrow). Beside the
 * person's own five areas, the word steps aside from navWide, and the icon where the wide controls
 * start. The business has three pages, so there its name always fits.
 *
 * Every page loads these, so they use sizes and conditions the shared stylesheet already has.
 */
const NARROW_BAR = "@container top-bar (max-width: 22.99rem)";
const CRAMPED_BAR = "@container top-bar (max-width: 17rem)";
const LINKS_FILL_THE_BAR = "@media screen and (min-width: 64rem) and (max-width: 71.998rem)";

/** The logo and the switch, in one row. */
export const switchRow = cva({ base: { display: "flex", alignItems: "center" } });

/** The Flump mark, which gives its place to the switch where the two do not both fit. */
export const logoBesideSwitch = cva({
  base: { display: "none", _navInline: { display: "inline-flex" } },
  variants: {
    space: {
      personal: { [LINKS_FILL_THE_BAR]: { display: "none" } },
      business: {},
    },
  },
});

export const switchSpot = cva({
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    minWidth: "0",
    // As tall as the logo, so the bar keeps its height where the switch takes the logo's place.
    height: "50px",
    _navInline: { ml: "1" },
  },
});

/** A button that names where you are: 44px on a touch screen, as the bar's other controls. */
export const switchButton = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "1",
    minWidth: "0",
    minHeight: "36px",
    // What a phone's bar leaves beside its padding and its 44px controls.
    maxWidth: "calc(100cqw - 1.5rem - 198px)",
    px: "2",
    borderRadius: "full",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.strong",
    backgroundColor: "surface.card",
    color: "text.primary",
    textStyle: "label.md",
    fontWeight: "semibold",
    cursor: "pointer",
    "@media (pointer: coarse)": { minHeight: "touch" },
    _hover: { backgroundColor: "surface.subtle" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    // Before hydration: cannot open yet.
    '&[aria-disabled="true"]': { cursor: "progress" },
  },
});

/** The icon of the space the page is in. */
export const switchIcon = cva({
  base: { flexShrink: "0", color: "primary", [NARROW_BAR]: { display: "none" } },
  variants: { space: { personal: { _navRoomy: { display: "none" } }, business: {} } },
});

export const switchArrow = cva({
  base: { flexShrink: "0", color: "primary", [CRAMPED_BAR]: { display: "none" } },
});

/** A company's name can be long, and the bar's row is not. */
export const switchName = cva({
  base: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "52" },
  variants: {
    space: {
      personal: { [LINKS_FILL_THE_BAR]: { display: "none" } },
      business: {},
    },
  },
});

export const switchPanel = cva({
  base: {
    position: "absolute",
    top: "100%",
    left: "0",
    // Fits beside the menu button on the smallest phone.
    width: "240px",
    padding: "2",
    borderRadius: "xl",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    backgroundColor: "surface.overlay",
    boxShadow: "overlay",
    zIndex: "dropdown",
    display: "flex",
    flexDirection: "column",
    gap: "1",
  },
});

export const switchOption = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "3",
    minHeight: "touch",
    p: "2",
    borderRadius: "lg",
    color: "text.primary",
    textDecoration: "none",
    _hover: { backgroundColor: "surface.subtle" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "-2px",
    },
  },
  variants: { current: { true: { backgroundColor: "primary.subtle" }, false: {} } },
});

export const optionTick = cva({ base: { flexShrink: "0", color: "primary" } });

export const optionWords = cva({
  base: { display: "flex", flexDirection: "column", flex: "1", minWidth: "0" },
});

export const optionName = cva({
  base: { textStyle: "label.md", fontWeight: "semibold", overflowWrap: "anywhere" },
});

export const optionHint = cva({ base: { textStyle: "body.sm", color: "text.secondary" } });

export const switchNote = cva({
  base: { px: "2", py: "1", margin: "0", textStyle: "body.sm", color: "text.secondary" },
});
