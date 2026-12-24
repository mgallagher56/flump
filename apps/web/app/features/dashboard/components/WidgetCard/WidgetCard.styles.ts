import { cva } from "@repo/ui/styled-system/css";

const BESIDE = "minmax(0, 1fr) clamp(11.5rem, 100% - 17.5rem, 60%)";

const PAIR = "@container sections (min-width: 58.5rem)";
const ALONE = "@container sections (min-width: 29rem)";
const LAST_ODD = "&:last-child:nth-child(odd)";
const IN_LAST_ODD = "[data-section-card]:last-child:nth-child(odd) &";

export const widgetCard = cva({
  base: {
    position: "relative",
    isolation: "isolate",
    borderWidth: "1px",
    borderTopWidth: "4px",
    borderStyle: "solid",
    borderColor: "border",
    // Two cards side by side on a phone (H2, 20 December 2026): 12px in, so a 320px screen
    // keeps room for the figure; 16px from sm and 20px from md as before.
    p: { base: "3", sm: "16px", md: "20px" },
    display: "grid",
    gridRow: "span 4",
    gridTemplateRows: "subgrid",
    gridTemplateColumns: "minmax(0, 1fr)",
    // No shared gap: each layer sets its own space, so the label sits with its figure (4px) and
    // apart from the header (20px), and the figure, line and link read as separate steps.
    gap: "0",
    minWidth: 0,
    height: "100%",
    _motionSafe: {
      transitionProperty: "border-color, box-shadow",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
    _motionReduce: { transition: "none" },
    ":root[data-motion='reduce'] &": { transition: "none" },
    _before: {
      content: '""',
      position: "absolute",
      inset: "0",
      zIndex: "-1",
      borderRadius: "inherit",
      pointerEvents: "none",
      opacity: "0",
      backgroundImage: "token(gradients.pointerLight)",
      _motionSafe: {
        transitionProperty: "opacity",
        transitionDuration: "fast",
        transitionTimingFunction: "standard",
      },
      _motionReduce: { transition: "none" },
      ":root[data-motion='reduce'] &": { transition: "none" },
      _highContrast: { display: "none", backgroundImage: "none" },
      "@media print": { display: "none", backgroundImage: "none" },
    },
    "@media screen and (forced-colors: none) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)":
      {
        "&[data-pointer-lit='true']:where(:root:not([data-motion='reduce']) *)": {
          boxShadow: "depthHover",
          _before: { opacity: "1" },
        },
      },
    "@media screen and (forced-colors: none)": {
      "&:has(:focus-visible)": {
        "--light-x": "50%",
        "--light-y": "0%",
        boxShadow: "depthHover",
        _before: { opacity: "1", transition: "none" },
      },
    },
    cursor: "pointer",
    // The top edge keeps its section colour on hover.
    _hover: {
      borderLeftColor: "border.strong",
      borderRightColor: "border.strong",
      borderBottomColor: "border.strong",
      "@media screen and (forced-colors: none)": {
        boxShadow: "depthHover",
      },
    },
    // One ring, on the card, and only for keyboard focus on its stretched link.
    "&:has(a:focus-visible)": {
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    _highContrast: {
      "&[data-card]": {
        backgroundImage: "none",
        boxShadow: "none",
      },
    },
    "@media print": {
      "&[data-card]": {
        backgroundImage: "none",
        boxShadow: "none",
      },
    },
  },
  variants: {
    graph: {
      true: {
        [PAIR]: { gridTemplateColumns: BESIDE, columnGap: "5" },
        [ALONE]: { [LAST_ODD]: { gridTemplateColumns: BESIDE, columnGap: "5" } },
      },
      false: {},
    },
    // Every card has the same 4px top edge in its section's colour, so none looks unfinished.
    // Before, the edge came from the domain map: teal and sage were solid, apricot used its pale
    // tint (so the debt card looked edgeless) and pay and tax fell back to grey. These are the
    // chart series colours (at least 3:1 on the card in both themes) and the Accounts petrol.
    colour: {
      teal: { borderTopColor: "chart.series1" },
      sage: { borderTopColor: "chart.series2" },
      apricot: { borderTopColor: "chart.series3" },
      violet: { borderTopColor: "chart.series4" },
      sky: { borderTopColor: "chart.series6" },
      rose: { borderTopColor: "chart.series5" },
      damson: { borderTopColor: "chart.accounts" },
    },
  },
  defaultVariants: {
    graph: false,
    colour: "teal",
  },
});

const aboveLink = {
  position: "relative",
  zIndex: "1",
  minWidth: "0",
  containerType: "inline-size",
  pointerEvents: "none",
  "& button": { pointerEvents: "auto" },
} as const;

export const widgetTop = cva({
  base: { ...aboveLink, gridColumn: "1 / -1" },
});

export const widgetHeader = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minWidth: 0,
    marginBottom: "20px",
    // A narrow card (two columns on a phone): the tile and the info button share the top row and
    // the name takes the row under them, so the name is never squeezed to a few letters. The
    // reading order stays tile, name, info button.
    "@container (max-width: 14rem)": {
      display: "grid",
      gridTemplateColumns: "auto minmax(0, 1fr)",
      gridTemplateAreas: '"tile info" "title title"',
      alignItems: "center",
      rowGap: "2",
      columnGap: "2",
      marginBottom: "3",
      "& > :nth-child(1)": { gridArea: "tile" },
      "& > h3": { gridArea: "title" },
      "& > :nth-child(3)": { gridArea: "info", justifySelf: "end" },
    },
  },
});

/**
 * The section's name, a quiet header: the colour edge and the icon tile already say which section
 * this is, so the name stays below the figure in rank (hierarchy audit, 9 December 2026).
 */
export const widgetTitle = cva({
  base: {
    textStyle: "heading.sm",
    fontSize: "sm",
    color: "text.secondary",
    margin: 0,
    minWidth: 0,
    overflowWrap: "anywhere",
  },
});

export const widgetLabelRow = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "1",
    minHeight: "6",
    minWidth: 0,
    marginBottom: "4px",
  },
});

export const widgetLabel = cva({
  // The same label as a KPI card's, one step larger: it names the figure, so it must be readable.
  base: { textStyle: "label.md", color: "text.muted", margin: 0 },
});

/** The info button, in the header's top right corner, above the card's stretched link. */
export const widgetWorkingWrap = cva({
  base: {
    position: "relative",
    zIndex: "1",
    display: "inline-flex",
    flex: "none",
    marginInlineStart: "auto",
  },
});

/**
 * The card's one figure, in the KPI value style so Home shows one figure size: 32px, stepping to
 * 2xl in a narrow card and on a phone, as KpiCard does. Words wrap at spaces; a long word breaks
 * only as a last resort.
 */
export const widgetFigure = cva({
  base: {
    textStyle: "numeric.kpi",
    "@container (max-width: 14rem)": { fontSize: "2xl" },
    "@media screen and (max-width: 39.99em)": { fontSize: "2xl" },
    // A 320px phone at 200% text leaves a card under 9rem wide: a seven-figure amount (never
    // split) still fits at lg.
    "@container (max-width: 9rem)": { fontSize: "lg" },
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
    overflowWrap: "break-word",
    // A figure passed as a node (`Money size="lg"`) takes the slot's type, so every card matches.
    // A badge beside the figure (`data-figure-aside`, the tax card's "Unverified estimate") keeps
    // its own size.
    "&& *:not([data-figure-aside], [data-figure-aside] *)": {
      fontFamily: "inherit",
      fontSize: "inherit",
      fontWeight: "inherit",
      lineHeight: "inherit",
      letterSpacing: "inherit",
    },
  },
});

/** "Not set": body size, muted, never larger or heavier than a real value (E16 P3.1). */
export const widgetUnset = cva({
  base: { textStyle: "body.md", color: "text.muted", margin: 0 },
});

export const widgetText = cva({
  base: { ...aboveLink, gridRow: "2 / 4" },
  variants: {
    graph: {
      true: {
        gridRow: "2",
        marginBottom: "3.5",
        [PAIR]: { gridRow: "2 / 4", marginBottom: "0" },
        [ALONE]: { [IN_LAST_ODD]: { gridRow: "2 / 4", marginBottom: "0" } },
      },
      false: {},
    },
  },
});

export const widgetGraph = cva({
  base: {
    display: "grid",
    gridRow: "3",
    [PAIR]: { gridColumn: "2", gridRow: "2 / 5" },
    [ALONE]: { [IN_LAST_ODD]: { gridColumn: "2", gridRow: "2 / 5" } },
  },
});

export const widgetEstimate = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: "2",
    rowGap: "1",
    textStyle: "body.sm",
    fontVariantNumeric: "tabular-nums",
    "@container (max-width: 9rem)": { fontSize: "xs" },
    color: "text.secondary",
    margin: 0,
    marginTop: "8px",
  },
});

export const widgetLine = cva({
  base: { textStyle: "body.sm", color: "text.muted", margin: 0, marginTop: "8px" },
});

export const widgetFooter = cva({
  base: {
    display: "flex",
    alignItems: "center",
    alignSelf: "start",
    gridRow: "4",
    marginTop: "16px",
    marginLeft: "-8px",
  },
});

export const widgetLink = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    paddingX: "8px",
    paddingY: "6px",
    minHeight: "32px",
    borderRadius: "md",
    textStyle: "label.md",
    color: "primary",
    textDecoration: "none",
    "&::after": {
      content: '""',
      position: "absolute",
      inset: "0",
    },
    _hover: {
      textDecoration: "underline",
      textUnderlineOffset: "3px",
    },
    // The card draws the focus ring (see widgetCard), so the link draws none of its own.
    _focusVisible: { outline: "none" },
  },
});
