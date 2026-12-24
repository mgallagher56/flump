import { cva } from "../../../styled-system/css";

/**
 * The header is narrower than 16rem: a phone at large text (375px at 200% text leaves a header of
 * about 10.7rem). At default text the narrowest header is 17rem (a 320px phone less 24px gutters),
 * so it never matches. A container query on the header in rem, so it follows the root font size
 * (browser text zoom), which an em media query never sees (as in TopBar and MobileBottomBar).
 */
const LARGE_TEXT_PHONE = "@container page-header (max-width: 15.99rem)";

/**
 * A viewport under 480px tall: a phone in landscape (812x375). The 67px app header and a full page
 * header there push the headline figure below the first view, so the header goes compact: no page
 * icon or description, a smaller h1 and less space below (P78). Also used by PageBody.
 */
export const SHORT_VIEWPORT =
  "@media screen and (max-height: 479.98px) and (orientation: landscape) and (pointer: coarse)";

/**
 * Under md the orb group is 56px tall and drifts up to 5px, while a one-line title is about 37px:
 * the title's line is held to 60px, so with the row gap the description always starts below the
 * orbs (owner, 22 Dec 2026). A title of two lines or more is taller already and does not grow.
 */
const CLEAR_OF_ORBS = {
  minHeight: { base: "60px", md: "0" },
  alignContent: { base: "center", md: "normal" },
  [SHORT_VIEWPORT]: { minHeight: "0" },
} as const;

/**
 * Below md: a wrapping flex row, read in order h1, description, then the actions on a row of their
 * own, so wrapped actions never sit between the h1 and its description (phone sweep 4). With no
 * description the actions sit beside the h1 when both fit, and drop under it otherwise, so the h1
 * is never squeezed and nothing overlaps it (phone audit RC-1). From md: the text and the
 * actions under it start at the top of the header, so every page's title sits at one height
 * (owner, 22 Dec 2026). The header is as tall as its words: a 128px floor left 130px of nothing
 * under a title with no description (owner, 24 Dec 2026). With orbs it is at least 72px, so the
 * 96px group ends inside the page's section gap, clear of what follows, and 180px is kept clear on
 * the right for them, so they sit beside text only. `position: relative` places the orb group.
 */
export const pageHeaderContainer = cva({
  base: {
    position: "relative",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: { base: "center", md: "start" },
    alignContent: { md: "start" },
    columnGap: "4",
    rowGap: { base: "2", md: "4" },
    width: "100%",
    minWidth: 0,
    mb: "5",
    containerType: "inline-size",
    containerName: "page-header",
    // A hair that follows the root font size (0 at default text, 1px at 200%): Chrome re-checks a
    // container query only when the container's size changes, so a text-size change after load
    // then re-checks LARGE_TEXT_PHONE.
    paddingInline: "calc(0.0625rem - 1px)",
    [SHORT_VIEWPORT]: { alignItems: "center", rowGap: "2", mb: "3" },
  },
  variants: {
    withOrbs: {
      // Beside the open side menu the orbs are smaller (OrbGroup), so the title keeps its line.
      true: {
        md: { paddingRight: "180px", minHeight: "72px" },
        _besideMenu: { paddingRight: "120px" },
      },
      false: {},
    },
  },
  defaultVariants: { withOrbs: false },
});

/** The orb group in the header. Gone on a phone at large text, where the title needs the room. */
export const pageHeaderOrbs = cva({
  base: { [LARGE_TEXT_PHONE]: { display: "none" } },
});

export const pageHeaderText = cva({
  // Below md its children join the header's flex line (h1 beside the actions, description below).
  base: { display: { base: "contents", md: "block" }, flex: "1 1 280px", minWidth: 0 },
});

export const pageHeaderTitle = cva({
  base: {
    textStyle: "pageTitle",
    textWrap: "balance",
    color: "text.primary",
    margin: "0",
    order: 1,
    // On its own one-line width: the actions drop under it when both do not fit.
    flex: { base: "1 1 auto", md: "initial" },
    minWidth: 0,
    maxWidth: "100%",
    overflowWrap: "break-word",
    [SHORT_VIEWPORT]: { textStyle: "heading.lg" },
  },
  variants: {
    /** Under md the orbs sit at the title's end: the title stops 112px short of the edge. */
    withOrbs: {
      true: {
        paddingRight: { base: "112px", md: "0" },
        ...CLEAR_OF_ORBS,
        [LARGE_TEXT_PHONE]: { paddingRight: "0", minHeight: "0" },
      },
      false: {},
    },
  },
  defaultVariants: { withOrbs: false },
});

/** The control's width beside a title below md: a coarse pointer's target. */
const TITLE_ASIDE_WIDTH = "44px";

/**
 * The h1 with a small control at its end, such as the page's help (18 Dec 2026): it takes no row
 * of its own. Joins the header's flex line below md as the h1 alone does. With orbs the row, not
 * the h1, stops 112px short of the edge, so the control stays clear of the orbs.
 */
export const pageHeaderTitleRow = cva({
  base: {
    // Below md, running text: the control follows the title's last word however many lines the
    // title takes. In columns it sat at the end of the widest line, away from the words of a
    // wrapped title (design review, 22 Dec 2026). From md a grid, where titles take one line.
    display: { base: "block", md: "grid" },
    gridTemplateColumns: "minmax(0, max-content) auto",
    justifyContent: "start",
    alignItems: "start",
    gap: "2",
    order: 1,
    flex: { base: "1 1 auto", md: "initial" },
    minWidth: 0,
    textStyle: "pageTitle",
    textWrap: "balance",
    [SHORT_VIEWPORT]: { textStyle: "heading.lg" },
    // The h1 keeps its own `order: 1` (for the header's wrapping line); inside this row it would
    // then follow the aside, so put it back first and the aside after the title.
    "& > h1": {
      order: 0,
      // Room for the control, held to the last word: an inline box's end padding never wraps away
      // from the word before it, so the control never starts a line on its own.
      paddingRight: { base: `calc(${TITLE_ASIDE_WIDTH} + 0.25rem)`, md: "0" },
      minHeight: "0",
      display: { base: "inline", md: "block" },
    },
  },
  variants: {
    withOrbs: {
      true: {
        paddingRight: { base: "112px", md: "0" },
        ...CLEAR_OF_ORBS,
        [LARGE_TEXT_PHONE]: { paddingRight: "0", minHeight: "0" },
      },
      false: {},
    },
  },
  defaultVariants: { withOrbs: false },
});

/**
 * Holds the control one title line tall, in the title's type, so it lines up with the title's last
 * line below md, and with its first from md.
 */
export const pageHeaderTitleAside = cva({
  base: {
    display: { base: "inline-flex", md: "flex" },
    // Drawn back over the room the h1 keeps, so it takes none of the line itself.
    width: { base: TITLE_ASIDE_WIDTH, md: "auto" },
    marginLeft: { base: `-${TITLE_ASIDE_WIDTH}`, md: "0" },
    verticalAlign: "top",
    alignItems: "center",
    flexShrink: 0,
    textStyle: "pageTitle",
    height: "1lh",
    [SHORT_VIEWPORT]: { textStyle: "heading.lg" },
  },
});

export const pageHeaderDescription = cva({
  base: {
    textStyle: "body.lg",
    color: "text.secondary",
    margin: "0",
    mt: { base: "0", md: "2" },
    maxWidth: "44ch",
    order: 5,
    minWidth: 0,
    flexBasis: { base: "100%", md: "auto" },
    // Out of sight but still read by screen readers (the visually hidden pattern), unlike
    // `display: none`, which would take the page's one-line description from them too.
    [SHORT_VIEWPORT]: {
      position: "absolute",
      width: "1px",
      height: "1px",
      margin: "-1px",
      padding: "0",
      overflow: "hidden",
      clip: "rect(0, 0, 0, 0)",
      whiteSpace: "nowrap",
      borderWidth: "0",
    },
  },
});

/** From md the actions drop under the text, so the orbs sit beside text only (spec 4). */
export const pageHeaderAside = cva({
  base: {
    flex: "0 1 auto",
    maxWidth: "100%",
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    gap: "3",
  },
  variants: {
    /** With a description, below md the actions follow it on their own row (order 6). */
    afterText: {
      true: { order: { base: 6, md: 2 }, flexBasis: "100%" },
      false: { order: 2, flexBasis: { md: "100%" } },
    },
  },
  defaultVariants: { afterText: false },
});

/** Quiet outlined pill, for example "Sample data". */
export const pageHeaderBadge = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    textStyle: "label.sm",
    color: "text.secondary",
    backgroundColor: "surface.sunken",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    borderRadius: "full",
    px: "3",
    py: "0.5",
    whiteSpace: "nowrap",
  },
});
