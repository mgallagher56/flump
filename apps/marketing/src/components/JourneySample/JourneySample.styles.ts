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

/** The bar and its readout: the readout is drawn over the bar's top edge, in CSS pixels. */
export const barWrap = css({ position: "relative" });

export const bar = css({
  display: "block",
  width: "100%",
  height: { base: "40px", md: "48px", lg: "56px" },
  borderRadius: "14px",
  backgroundColor: "color-mix(in oklab, {colors.text.primary} 7%, transparent)",
  overflow: "hidden",
});

/**
 * Each outgoing's colour, by its budget category, from the chart series so neighbours stay apart
 * (the owner found six mint shades hard to tell apart, 16 Dec 2026). Card and loan payments keep
 * the debt colour, apricot, never rose (MK6, MC2); no violet or rose (MC1) and no status colour.
 * Every colour clears 3:1 on the card in both themes. Any other category takes the neutral series.
 */
const TONES = {
  housing: "chart.series1",
  bills: "chart.series7",
  food: "chart.series2",
  savings: "chart.series6",
  debt: "chart.debt",
  other: "chart.series8",
} as const;

type BudgetTone = keyof typeof TONES;

const CATEGORY_TONES = new Map<string, BudgetTone>([
  ["housing", "housing"],
  ["bills", "bills"],
  ["food", "food"],
  ["savings", "savings"],
  ["debt", "debt"],
]);

/** A budget category's tone: its own, or the neutral one. */
export const budgetTone = (category: string): BudgetTone => CATEGORY_TONES.get(category) ?? "other";

/** Hover, focus and tap highlight: the other parts of the bar step back. */
const highlight = {
  _motionSafe: {
    transitionProperty: "fill-opacity, stroke-opacity",
    transitionDuration: "marketing.hover",
    transitionTimingFunction: "marketing.calm",
  },
} as const;

export const barSegment = cva({
  base: { transformBox: "fill-box", transformOrigin: "left center", ...highlight },
  variants: {
    tone: {
      housing: { fill: TONES.housing },
      bills: { fill: TONES.bills },
      food: { fill: TONES.food },
      savings: { fill: TONES.savings },
      debt: { fill: TONES.debt },
      other: { fill: TONES.other },
    },
    dim: { true: { fillOpacity: "0.3" }, false: {} },
  },
  defaultVariants: { dim: false },
});

/**
 * What is left over: the space that remains, outlined with a neutral dashed line so it never reads
 * as a category's colour (housing takes the mint series).
 */
export const barLeftOver = cva({
  base: {
    fill: "none",
    stroke: "border.strong",
    strokeWidth: "1.5",
    strokeDasharray: "5 4",
    // Its inside answers the pointer too, though it is not filled.
    pointerEvents: "visible",
    transformBox: "fill-box",
    transformOrigin: "left center",
    ...highlight,
  },
  variants: { dim: { true: { strokeOpacity: "0.3" }, false: {} } },
  defaultVariants: { dim: false },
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

export const readoutBox = css({
  fill: "surface.card",
  stroke: "border",
  strokeWidth: "1",
});

export const readoutText = css({
  fill: "text.primary",
  fontSize: "sm",
  fontWeight: "semibold",
  fontVariantNumeric: "tabular-nums",
});

/** The legend's columns: one, or two once the panel is wide enough. */
const legendGrid = {
  display: "grid",
  gap: { base: "3px 16px", md: "6px 24px" },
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
export const row = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "{spacing.3} 1fr auto",
    alignItems: "center",
    gap: "2",
    marginInline: "-1",
    paddingInline: "1",
    borderRadius: "sm",
    fontSize: { base: "sm", md: "md" },
    "& > :last-child": { fontVariantNumeric: "tabular-nums" },
  },
  variants: {
    active: { true: { backgroundColor: "surface.subtle" }, false: {} },
  },
  defaultVariants: { active: false },
});

export const swatch = cva({
  base: { width: "12px", height: "12px", borderRadius: "3px" },
  variants: {
    tone: {
      housing: { backgroundColor: TONES.housing },
      bills: { backgroundColor: TONES.bills },
      food: { backgroundColor: TONES.food },
      savings: { backgroundColor: TONES.savings },
      debt: { backgroundColor: TONES.debt },
      other: { backgroundColor: TONES.other },
      leftOver: {
        borderWidth: "1.5px",
        borderStyle: "dashed",
        borderColor: "border.strong",
        backgroundColor: "transparent",
      },
    },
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

/* ----- The picture: the Home page's three figures ----- */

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
