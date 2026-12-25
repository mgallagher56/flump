import { css, cva } from "@repo/ui/styled-system/css";

/*
 * The journey's samples at prototype 11's size and styling (`p11-v-*` in `stops/stops.css`): glass
 * panels holding the sample household's figures, each tagged "Example". Mint and neutrals only,
 * debt in the debt colour (MK5, MK6): no violet or rose on any panel, chart or label. Figures are
 * tabular. The panel is its own container, so its inner grids follow its width.
 */

/** The glass panel (`p11-v-panel`): a 24px card with a faint sheen. */
export const panel = css({
  position: "relative",
  containerType: "inline-size",
  minWidth: "0",
  margin: "0",
  padding: { base: "16px", md: "22px", xl: "28px" },
  borderRadius: { base: "20px", md: "24px" },
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "material.glass.border",
  backgroundColor: "material.glass.fill",
  backgroundImage: "linear-gradient(155deg, token(colors.material.glass.sheen), transparent 45%)",
  boxShadow: "card",
  color: "text.primary",
  "& p, & dl, & dd, & figure": { margin: "0" },
});

/** A label with its "Example" tag beside it. */
export const tagged = css({
  display: "inline-flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: "2",
});

/* ----- Budget: the bar, the outgoings, left over and breathing room ----- */

export const budget = css({
  display: "grid",
  gap: { base: "10px", md: "4" },
});

export const budgetIn = css({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  flexWrap: "wrap",
  gap: "4px 12px",
  color: "text.secondary",
  fontSize: "md",
  "& strong": {
    color: "text.primary",
    fontSize: "2xl",
    fontWeight: "bold",
    fontVariantNumeric: "tabular-nums",
  },
});

/** The bar and its readout: the readout sits centred on the bar. */
export const barWrap = css({ position: "relative" });

export const bar = css({
  display: "block",
  width: "100%",
  height: { base: "40px", md: "48px", lg: "56px" },
  borderRadius: "14px",
  backgroundColor: "color-mix(in oklab, {colors.text.primary} 7%, transparent)",
  overflow: "hidden",
});

/** Hover, focus and tap highlight: the other parts of the bar step back. */
const highlight = {
  _motionSafe: {
    transitionProperty: "fill-opacity, stroke-opacity",
    transitionDuration: "marketing.hover",
    transitionTimingFunction: "marketing.calm",
  },
} as const;

/**
 * Each outgoing's colour, from its budget category in data-tone, in the chart series so neighbours
 * stay apart (the owner found six mint shades hard to tell apart, 16 Dec 2026). Card and loan
 * payments keep the debt colour, apricot, never rose (MK6, MC2); no violet or rose (MC1) and no
 * status colour. Every colour clears 3:1 on the card in both themes. Any other category keeps the
 * neutral series. One table: the bar's part (its fill) and its legend swatch (its background)
 * both paint with it through currentColor. The tone, the dimmed parts and the lit row are data
 * attributes on static classes, so no colour table rides in the page's script: the area pages
 * had under 1 KB of their weight budget left (MK12).
 */
export const tone = css({
  color: "chart.series8",
  '&[data-tone="housing"]': { color: "chart.series1" },
  '&[data-tone="bills"]': { color: "chart.series7" },
  '&[data-tone="food"]': { color: "chart.series2" },
  '&[data-tone="savings"]': { color: "chart.series6" },
  '&[data-tone="debt"]': { color: "chart.debt" },
});

/** A part of the bar, painted in its tone and stepped back with data-dim. */
export const barSegment = css({
  fill: "currentColor",
  transformBox: "fill-box",
  transformOrigin: "left center",
  ...highlight,
  "&[data-dim]": { fillOpacity: "0.3" },
});

/**
 * What is left over: the space that remains, outlined with a neutral dashed line so it never reads
 * as a category's colour (housing takes the mint series). Stepped back with data-dim.
 */
export const barLeftOver = css({
  fill: "none",
  stroke: "border.strong",
  strokeWidth: "1.5",
  strokeDasharray: "5 4",
  // Its inside answers the pointer too, though it is not filled.
  pointerEvents: "visible",
  transformBox: "fill-box",
  transformOrigin: "left center",
  ...highlight,
  "&[data-dim]": { strokeOpacity: "0.3" },
});

/** The readout over the bar (as the line charts' readout): what the part is and its amount. */
export const readoutLayer = css({
  position: "absolute",
  inset: "0",
  width: "100%",
  height: "100%",
  overflow: "visible",
  pointerEvents: "none",
});

/** The legend's columns: one, or two once the panel is wide enough. */
const legendGrid = {
  display: "grid",
  gap: { base: "3px 16px", md: "6px 40px" },
  "@container (min-width: 26rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
} as const;

/** The legend: the list of outgoings, then the left-over key in the next cell. */
export const rows = css(legendGrid);

export const rowList = css({
  ...legendGrid,
  gridColumn: "1 / -1",
  listStyle: "none",
  margin: "0",
  padding: "0",
});

/**
 * A legend row: a plain row that lights, with its part of the bar, while the pointer is on it.
 * Padded into its own margin, so the legend sits where it did.
 */
export const row = css({
  display: "grid",
  gridTemplateColumns: "{spacing.3} 1fr auto",
  alignItems: "center",
  gap: "2",
  marginInline: "-1",
  paddingInline: "1",
  borderRadius: "sm",
  fontSize: { base: "sm", md: "md" },
  "& > :last-child": { fontVariantNumeric: "tabular-nums" },
  "&[data-active]": { backgroundColor: "surface.subtle" },
});

/** A legend swatch, painted in its part's tone; "leftOver" is the dashed key. */
export const swatch = css({
  width: "12px",
  height: "12px",
  borderRadius: "3px",
  backgroundColor: "currentColor",
  '&[data-tone="leftOver"]': {
    borderWidth: "1.5px",
    borderStyle: "dashed",
    borderColor: "border.strong",
    backgroundColor: "transparent",
  },
});

export const foot = css({
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: "3",
  paddingTop: "14px",
  borderTopWidth: "1px",
  borderTopStyle: "solid",
  borderTopColor: "border",
});

export const stat = css({
  display: "grid",
  gap: "2px",
  color: "text.secondary",
  fontSize: "sm",
  "& strong": {
    color: "text.primary",
    fontSize: { base: "2xl", lg: "3xl" },
    fontWeight: "bold",
    letterSpacing: "-0.02em",
    fontVariantNumeric: "tabular-nums",
  },
});

/* ----- Charts: savings and debt ----- */

export const graph = css({
  display: "grid",
  gap: "14px",
});

export const graphHead = css({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  flexWrap: "wrap",
  gap: "4px 16px",
});

export const graphTitle = css({
  color: "text.secondary",
  fontSize: "md",
});

export const graphFigure = cva({
  base: { color: "text.primary", fontWeight: "bold", letterSpacing: "-0.02em" },
  variants: {
    /**
     * An area page's set piece: the larger figure from 48rem, as the approved area prototypes
     * (prototype 11's clamp, about 37px at 1000px), so a narrow panel stacks the title above it.
     */
    setPiece: {
      false: { fontSize: { base: "3xl", lg: "4xl" } },
      true: { fontSize: { base: "3xl", md: "4xl" } },
    },
  },
  defaultVariants: { setPiece: false },
});

export const graphNote = css({
  color: "text.secondary",
  fontSize: "sm",
  lineHeight: "1.5",
});

export const graphFacts = css({
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: "3",
  paddingTop: "3",
  borderTopWidth: "1px",
  borderTopStyle: "solid",
  borderTopColor: "border",
  "& dt": { color: "text.secondary", fontSize: "xs" },
  "& dd": { fontSize: "lg", fontWeight: "bold", fontVariantNumeric: "tabular-nums" },
});

/** The short line under a fact's figure, such as the interest an example extra takes off. */
export const factNote = css({
  display: "block",
  color: "text.secondary",
  fontSize: "sm",
  fontWeight: "normal",
  fontVariantNumeric: "tabular-nums",
});

/** A chart line's mark beside the fact it is about. */
export const lineKey = css({
  display: "inline-block",
  width: "20px",
  height: "4px",
  marginInlineEnd: "1.5",
  verticalAlign: "middle",
  stroke: "chart.series4",
  strokeWidth: "3",
  strokeLinecap: "round",
});

/** The slider that changes one of the set piece's example figures. */
export const tryFigure = css({ paddingTop: "3" });

/** Under the accounts tiles, which are not in one panel: a panel of its own, over the bubbles. */
export const tryPanel = css({ marginTop: "4" });

/* ----- The picture: net worth, left over, breathing room and what you owe ----- */

export const dash = css({
  display: "grid",
  gap: "14px",
});

export const dashHead = css({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  fontSize: "lg",
  fontWeight: "bold",
});

export const dashTiles = css({
  display: "grid",
  gap: "3",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  // One column in a narrow panel (the phone outline on the mobile app page and band), so
  // "Breathing room" and its figure are never cut off.
  "@container (max-width: 280px)": { gridTemplateColumns: "minmax(0, 1fr)" },
});

export const dashTile = cva({
  base: {
    display: "grid",
    gap: "1",
    padding: "14px 16px",
    borderRadius: "16px",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "surface.subtle",
  },
  variants: {
    lead: {
      // The headline figure: the hero block, with prototype 11's two washes (`p11-v-dash__tile--hero`):
      // sky at the top right and violet at the foot.
      true: {
        gridColumn: "1 / -1",
        backgroundColor: "surface.hero",
        borderColor: "border.hero",
        backgroundImage:
          "radial-gradient(circle at 88% 20%, color-mix(in oklab, {colors.chart.series6} 22%, transparent), transparent 50%), radial-gradient(circle at 70% 110%, color-mix(in oklab, {colors.chart.series4} 18%, transparent), transparent 50%)",
      },
      false: {},
    },
  },
});

/** A tile's label with its info tip beside it. */
export const dashLabelRow = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "1",
  minWidth: "0",
});

export const dashLabel = cva({
  base: { fontSize: "sm" },
  variants: {
    lead: { true: { color: "text.onHero" }, false: { color: "text.secondary" } },
  },
});

export const dashFigure = cva({
  base: { fontWeight: "bold", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" },
  variants: {
    lead: {
      true: {
        color: "text.heroFigure",
        fontSize: { base: "4xl", lg: "5xl" },
        // A narrow panel (the phone outline) keeps the phone size at every screen width.
        "@container (max-width: 280px)": { fontSize: "4xl" },
      },
      false: { color: "text.primary", fontSize: { base: "2xl", lg: "3xl" } },
    },
  },
});

/* ----- Pay: the PAYE, self-employed or both switch and the self-employed example ----- */

/** The Pay set piece: the switch, then the payslip, the self-employed example or both. */
export const payViews = css({
  display: "grid",
  gap: "4",
  minWidth: "0",
  // The switch over the middle of the example, which is narrower than its column on a tablet.
  "& > fieldset": { justifySelf: "center" },
});

export const seSlip = css({
  display: "grid",
  gap: "3",
});

export const seHead = css({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "2",
  fontSize: "lg",
  fontWeight: "bold",
});

export const seRows = css({
  display: "grid",
  gap: "6px",
  "& > div": {
    display: "flex",
    justifyContent: "space-between",
    gap: "3",
    fontSize: { base: "sm", md: "md" },
  },
  "& dt": { color: "text.secondary" },
  "& dd": { fontVariantNumeric: "tabular-nums" },
});

export const seBill = css({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  flexWrap: "wrap",
  gap: "3",
  paddingTop: "3",
  borderTopWidth: "1px",
  borderTopStyle: "solid",
  borderTopColor: "border",
  fontSize: "md",
  "& strong": {
    fontSize: { base: "2xl", lg: "3xl" },
    letterSpacing: "-0.02em",
    fontVariantNumeric: "tabular-nums",
  },
});

/** "Unverified estimate" with its info tip, under the bill. */
export const seNotice = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "1",
  color: "text.secondary",
  fontSize: "sm",
});
