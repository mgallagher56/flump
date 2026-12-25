import { cva } from "../../../styled-system/css";

/** The tool's card: one bordered surface holding the header, the split and the sign-up button. */
export const debtRoot = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "5",
    width: "100%",
    minWidth: "0",
    backgroundColor: "surface.card",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    borderRadius: "2xl",
    padding: { base: "4", sm: "8" },
  },
});

export const debtHeader = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

export const debtTitle = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: "0" },
});

export const debtIntro = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: "0", maxWidth: "70ch" },
});

/** Left column: the list of debts (the core input), then the one slider. */
export const debtControls = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: "0" },
});

export const debtList = cva({
  base: { display: "flex", flexDirection: "column", gap: "3", minWidth: "0" },
  variants: {
    /**
     * A balance each and nothing else (the short form, details closed): the debts sit two by two
     * where there is room, so the form stays about as tall as the result beside it.
     */
    paired: {
      true: {
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 11rem), 1fr))",
        columnGap: "4",
        // A name that wraps keeps its field level with the one beside it.
        "& > fieldset": { borderTopWidth: "0", paddingBlock: "0", alignSelf: "end" },
      },
      false: {},
    },
  },
  defaultVariants: { paired: false },
});

/**
 * One debt, with no border of its own (no card in a card): rows are split by a quiet rule.
 * At every width the name and the actions share the top line and the fields sit below at full
 * width, so the name never wraps beside the balance.
 */
export const debtRow = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    alignItems: "center",
    columnGap: "3",
    rowGap: "2",
    minWidth: "0",
    margin: "0",
    padding: "0",
    paddingBlock: "3",
    border: "none",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    "&:first-of-type": { borderTopWidth: "0", paddingTop: "0" },
  },
});

/** Floated so the legend takes part in the row's grid instead of sitting on the border. */
export const debtRowLegend = cva({
  base: {
    float: "left",
    gridColumn: { base: "1 / -1", sm: "1" },
    gridRow: "1",
    alignSelf: "center",
    padding: "0",
    textStyle: "label.md",
    color: "text.primary",
  },
});

/**
 * Below `sm` the actions sit on their own line under the debt name, so the name keeps the full
 * width instead of wrapping to three lines beside them (phone audit P75). From `sm` they sit
 * beside the name.
 */
export const debtRowActions = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "1",
    justifySelf: { base: "start", sm: "end" },
    // The outer button's hidden side padding, so its word sits on the column's edge.
    marginInlineStart: { base: "-4", sm: "0" },
    marginInlineEnd: { base: "0", sm: "-4" },
    gridColumn: { base: "1 / -1", sm: "2" },
    gridRow: { base: "2", sm: "1" },
  },
});

/**
 * The fields wrap to as many columns as fit, so a row never forces sideways scrolling at 375px
 * (known #10). Open, the minimum sits beside the balance and the rate goes below.
 */
export const debtRowFields = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 10rem), 1fr))",
    gap: "3",
    minWidth: "0",
    alignItems: "end",
    gridColumn: "1 / -1",
    gridRow: { base: "3", sm: "2" },
  },
});

export const debtAddButton = cva({
  base: { alignSelf: "flex-start", gap: "2" },
});

/** Right column: the outcome, the two methods, the sign-up button and the details. */
export const debtContent = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: "0" },
});

/**
 * Outcome cards. The first card (the outcome) spans the full row; the supporting cards (at most
 * two) share the row below from `sm`, and stack on a phone.
 */
export const debtOutcomes = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
    gap: "3",
    fontVariantNumeric: "tabular-nums",
    "& > :first-child": { gridColumn: "1 / -1" },
    // A lone supporting figure takes the whole row instead of leaving a half-width gap.
    "& > :nth-child(2):last-child": { gridColumn: "1 / -1" },
  },
  variants: {
    /** Short form: the two ways share one row from `sm`, with equal weight. */
    shortForm: {
      true: {
        "& > :first-child": { gridColumn: "auto" },
        "& > :nth-child(2):last-child": { gridColumn: "auto" },
      },
      false: {},
    },
  },
  defaultVariants: { shortForm: false },
});

/** A worded outcome (no balance) at the same size as a figure, so the card keeps its rhythm. */
export const debtOutcomeText = cva({
  base: { textStyle: "numeric.lg", color: "text.primary" },
});

export const debtExplainer = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    margin: "0",
    textStyle: "body.sm",
    color: "text.secondary",
    "& p": { margin: "0" },
  },
});

export const debtDetails = cva({
  base: { fontVariantNumeric: "tabular-nums", overflowX: "auto" },
});

export const debtCta = cva({
  base: { alignSelf: { base: "stretch", sm: "flex-start" }, gap: "2" },
});

/** The two quiet drawers ("Show details", the explainer) as one group with one even gap. */
export const debtDrawers = cva({
  base: { display: "flex", flexDirection: "column", gap: "2", minWidth: "0" },
});
