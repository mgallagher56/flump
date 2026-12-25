import { cva } from "../../../styled-system/css";

/**
 * The row of an area's pages, across the page under the top bar. It scrolls away with the page: only
 * the top bar stays. A hairline parts it from the page, as the top bar's own does.
 */
export const areaTabsRoot = cva({
  base: {
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border",
    // Clear of the notch on a phone held sideways.
    paddingLeft: "env(safe-area-inset-left)",
    paddingRight: "env(safe-area-inset-right)",
  },
});

/**
 * The column the row's words line up with: the page's own (`page.max` and its gutters), so the first
 * word starts where the page's title does.
 */
export const areaTabsInner = cva({
  base: {
    width: "100%",
    // The page's own column plus the web shell's 24px each side: `PageBody` counts only the rest of
    // its gutter inside `page.max` there (see `pageBody`), so on a wide screen both start together.
    maxWidth: "calc(token(sizes.page.max) + 3rem)",
    marginInline: "auto",
    paddingInline: { base: "page.gutter.sm", md: "page.gutter.md", lg: "page.gutter.lg" },
  },
  variants: {
    // Over a page that keeps to one narrower column (`sizes.5xl`, Settings), with its gutters.
    narrow: { true: { maxWidth: "calc(token(sizes.5xl) + 2 * token(spacing.page.gutter.lg))" } },
  },
});

/**
 * Scrolls the links sideways where they do not fit (a phone at large text), with a fade at an edge
 * that hides one (`updateOverflowCue`), and never widens the page. The scrollbar is not drawn: it
 * would sit on the current page's line, and the fade says there is more.
 */
export const areaTabsScroller = cva({
  base: {
    contain: "inline-size",
    overflowX: "auto",
    overflowY: "hidden",
    overscrollBehaviorX: "contain",
    scrollbarWidth: "none",
    "&::-webkit-scrollbar": { display: "none" },
    "--area-tabs-fade-start": "0px",
    "--area-tabs-fade-end": "0px",
    "&[data-overflow-start], &[data-overflow-end]": {
      maskImage:
        "linear-gradient(to right, transparent 0, black var(--area-tabs-fade-start), black calc(100% - var(--area-tabs-fade-end)), transparent 100%)",
    },
    "&[data-overflow-start]": { "--area-tabs-fade-start": "token(spacing.8, 2rem)" },
    "&[data-overflow-end]": { "--area-tabs-fade-end": "token(spacing.8, 2rem)" },
  },
});

export const areaTabsList = cva({
  base: {
    display: "inline-flex",
    verticalAlign: "top",
    // The current page's line (a link's `::before`) stacks inside the row, under every name.
    isolation: "isolate",
    // Space between links, not padding in them, so the line is as wide as the name above it.
    gap: { base: "5", md: "6" },
    listStyle: "none",
    padding: "0",
    margin: "0",
  },
});

export const areaTabsItem = cva({ base: { flexShrink: "0" } });

export const areaTabsLink = cva({
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    gap: "2",
    minHeight: "12",
    color: "text.secondary",
    textStyle: "label.md",
    fontWeight: "semibold",
    whiteSpace: "nowrap",
    textDecoration: "none",
    _motionSafe: {
      transitionProperty: "color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
    _hover: { color: "text.primary" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "-2px",
      borderRadius: "control",
    },
    // The current page: primary ink and a line under it. The line is its own layer the size of the
    // link, so it can slide from page to page (`useSlidingMarker`). A border, not a shadow or a
    // fill, so forced colours keep it.
    '&[aria-current="page"], &[aria-current="page"]:hover': { color: "primary" },
    _before: {
      position: "absolute",
      inset: "0",
      zIndex: "-1",
      borderBottomWidth: "3px",
      borderBottomStyle: "solid",
      borderBottomColor: "primary",
      boxSizing: "border-box",
    },
    '&[aria-current="page"]::before': { content: '""' },
  },
});

/** A page's full name, from the nav breakpoint up when it also has a short one. */
export const areaTabsFullLabel = cva({
  base: {},
  variants: { hasShort: { true: { display: { base: "none", _navInline: "inline" } } } },
});

/** A page's short name, on phones. */
export const areaTabsShortLabel = cva({ base: { _navInline: { display: "none" } } });

export const areaTabsBadge = cva({
  base: {
    textStyle: "label.sm",
    color: "text.secondary",
    backgroundColor: "surface.sunken",
    borderRadius: "full",
    px: "2",
  },
});
