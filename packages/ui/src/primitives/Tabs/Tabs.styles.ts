import { cva } from "../../../styled-system/css";

/**
 * Below 400px the tab row becomes a grid of two equal columns instead of a row that scrolls
 * sideways, so every label is in view (phone audit P06, P07): two tabs sit side by side, four make
 * a 2x2 grid and an odd last tab takes the full row. Two columns at every text
 * size, so two tabs never stack and push the page's hero down; a long label wraps in its cell.
 */
const NARROW = "@media screen and (max-width: 399.98px)";

/**
 * Three tabs share one row, so none is left alone under the other two. In rem: a reader who sets
 * larger text in the browser, or zooms in, gets the two columns above.
 */
const NARROW_THREE = "@media screen and (min-width: 20rem) and (max-width: 399.98px)";

/**
 * The root never grows past its parent, so a long tab list scrolls instead of widening the page. It
 * asks for the parent's full width: the scroller below gives its ancestors no width of its own, so
 * in a flex row an automatic width is 0 and the tabs cannot be seen or pressed.
 */
export const tabsRoot = cva({
  base: { width: "100%", minWidth: "0", maxWidth: "100%" },
});

/**
 * Holds the track and scrolls it sideways when it is wider than the space it has (375px with four
 * tabs). `contain: inline-size` stops the track's width counting towards its ancestors' minimum
 * width, so a grid or flex parent can never be pushed wider than the page by a long tab list. As a
 * block it takes its parent's full width; the triggers' focus ring is drawn inside the trigger
 * (`outlineOffset: -2px`), so the scroll clip never cuts it.
 *
 * Scroll cue: when tabs are hidden past an edge, Tabs sets `data-overflow-start` or
 * `data-overflow-end` and that edge fades out through a mask, so a clipped list reads as "more this
 * way". The mask is static (no animation), so it needs no reduced-motion handling.
 */
export const tabsScroller = cva({
  base: {
    display: "block",
    width: "100%",
    maxWidth: "100%",
    contain: "inline-size",
    overflowX: "auto",
    overflowY: "hidden",
    overscrollBehaviorX: "contain",
    scrollbarWidth: "thin",
    "--tabs-fade-start": "0px",
    "--tabs-fade-end": "0px",
    "&[data-overflow-start], &[data-overflow-end]": {
      maskImage:
        "linear-gradient(to right, transparent 0, black var(--tabs-fade-start), black calc(100% - var(--tabs-fade-end)), transparent 100%)",
    },
    "&[data-overflow-start]": { "--tabs-fade-start": "token(spacing.8, 2rem)" },
    "&[data-overflow-end]": { "--tabs-fade-end": "token(spacing.8, 2rem)" },
  },
});

/** Segmented track, as wide as its tabs; `tabsScroller` scrolls it when that is too wide. */
export const tabsList = cva({
  base: {
    display: "inline-flex",
    // The marker (a tab's `::before`) stacks inside the track: over its fill, under every label.
    isolation: "isolate",
    alignItems: "center",
    verticalAlign: "top",
    backgroundColor: "surface.sunken",
    borderRadius: "xl",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    // Sunken: a faint shade pressed in at the top (app redesign 2.6).
    boxShadow: "tabTrack",
    [NARROW]: {
      display: "grid",
      // Tabs in one row are one height, also when only one label wraps.
      alignItems: "stretch",
      width: "100%",
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      "& > :last-child:nth-child(odd)": { gridColumn: "1 / -1" },
    },
    [NARROW_THREE]: {
      "&:has(> :nth-child(3):last-child)": {
        gridTemplateColumns: "repeat(3, minmax(min-content, 1fr))",
        "& > :last-child": { gridColumn: "auto" },
      },
    },
  },
  variants: {
    size: {
      sm: { padding: "2px", gap: "2px" },
      md: { padding: "4px", gap: "4px" },
    },
  },
  defaultVariants: { size: "md" },
});

export const tabPanel = cva({
  base: {
    marginTop: "4",
    borderRadius: "lg",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
  variants: {
    // Radix keeps a force-mounted panel visible, so hide inactive ones here (out of the a11y tree).
    keepMounted: {
      true: { "&[data-state='inactive']": { display: "none" } },
      false: {},
    },
  },
  defaultVariants: { keepMounted: false },
});

export const tabTrigger = cva({
  base: {
    position: "relative",
    display: "inline-flex",
    flexShrink: "0",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    whiteSpace: "nowrap",
    fontWeight: "semibold",
    color: "text.muted",
    backgroundColor: "transparent",
    borderRadius: "lg",
    border: "none",
    cursor: "pointer",
    _motionSafe: {
      transitionProperty: "color",
      transitionDuration: "base",
      transitionTimingFunction: "standard",
    },
    // The current tab is raised out of the track: lit from the top (white at 0.4 of the card's lit
    // edge, off-white here as no raw colour is allowed) with its own edge and drop (spec 2.6).
    // The raise is its own layer behind the label, so it can slide from tab to tab
    // (`useSlidingMarker`).
    "&[data-state='active']": { color: "text.primary" },
    _before: {
      position: "absolute",
      inset: "0",
      zIndex: "-1",
      borderRadius: "inherit",
      backgroundColor: "surface.card",
      // A token (gradients.tabCurrent) that switches with the theme, so it ships once as CSS (G11).
      backgroundImage: "token(gradients.tabCurrent)",
      boxShadow: "tabCurrent",
      _highContrast: { backgroundImage: "none" },
    },
    // Only the current one has a layer to draw.
    "&[data-state='active']::before": { content: '""' },
    _hover: {
      color: "text.primary",
    },
    _disabled: { cursor: "not-allowed", opacity: 0.5 },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "-2px",
    },
    // A tab focused by a mouse or touch shows no ring (see POINTER_FOCUS in Tabs.tsx).
    "&[data-pointer-focus]:focus-visible": { outline: "none" },
    // 44px on touch screens, whatever the size (phone audit P05).
    "@media (pointer: coarse)": { minHeight: "touch" },
    // In the narrow grid a label may wrap inside its cell rather than be cut.
    [NARROW]: { whiteSpace: "normal", textAlign: "center", minWidth: 0 },
    [NARROW_THREE]: {
      "&:is(:nth-child(3):last-child, :has(~ :nth-child(3):last-child))": { paddingInline: "1" },
    },
  },
  variants: {
    size: {
      // Both sizes use the 14px label step: 12px is below the label floor. `sm` (the ScenarioZone
      // tools row) has tighter side padding so a three-tool row ("Overpayment", "Rate change",
      // "Overpay or save") still fits the 343px a 375px screen leaves; a longer row scrolls in
      // `tabsScroller` with its edge fades (below 400px it wraps, see NARROW). On a fine pointer
      // 32px (sm), 36px (md); 44px on touch.
      sm: { minHeight: "32px", paddingBlock: "1", paddingInline: "1.5", fontSize: "sm" },
      md: { minHeight: "36px", paddingBlock: "2", paddingInline: "4", fontSize: "sm" },
    },
  },
  defaultVariants: { size: "md" },
});
