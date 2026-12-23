import { css, cva } from "@repo/ui/styled-system/css";

/** A checkbox with its InfoTip beside it (outside the label, so a tap on the icon never toggles
 * the box). */
export const checkboxRow = css({ display: "flex", alignItems: "center", gap: "1" });

/** The hero and its one note line, kept close so the note reads as part of the hero. */
export const heroGroup = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const controlsCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    p: "5",
    borderRadius: "xl",
    bg: "surface.card",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
  },
});

export const resultsStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
  },
});

export const fieldGrid = cva({
  base: {
    display: "grid",
    // minmax(0, 1fr), not 1fr: a bare 1fr track never narrows below an input's natural width,
    // which pushed the fields past a 320px screen (WCAG 1.4.10 reflow).
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
    gap: "4",
  },
});

export const promptLink = cva({
  base: {
    color: "primary",
    textDecoration: "underline",
    fontWeight: "medium",
    fontSize: "sm",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});

export const fieldGroup = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1.5",
  },
});

export const fieldLabel = cva({
  base: {
    fontSize: "sm",
    fontWeight: "medium",
    color: "text.secondary",
  },
});

/** A group of fields under its own heading. A fieldset is as wide as its content until told not to be. */
export const fieldsetGroup = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1.5",
    minWidth: 0,
    margin: 0,
    padding: 0,
    borderWidth: 0,
  },
});

/** The heading over a group of fields, a step above their own labels. */
export const fieldsetLegend = cva({
  base: { padding: 0, marginBottom: "3", textStyle: "heading.sm", color: "text.primary" },
});

/** A pair of fields, one above the other: side by side, a wrapped label splits the boxes. */
export const fieldsetFields = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", marginBottom: "1" },
});

/** One spending change: its name, its two fields and Remove. */
export const spendingStep = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: "4",
    minWidth: 0,
    margin: 0,
    marginTop: "3",
    p: "3",
    borderRadius: "md",
    bg: "surface.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
  },
});

/** A change's name, inside its box: floated, a legend no longer sits across the border. */
export const spendingStepName = cva({
  base: {
    float: "left",
    padding: 0,
    fontSize: "sm",
    fontWeight: "semibold",
    color: "text.primary",
  },
});

/** A group's one button, as wide as its words. */
export const groupAction = cva({
  base: { alignSelf: "flex-start", marginTop: "2" },
});

/**
 * The yearly target's "choose one": 12px to the figure or budget lines after it (the field group's
 * 6px gap is for a label and its own control).
 */
export const targetChoice = cva({
  base: { marginBottom: "1.5" },
});

export const budgetLinesList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    mt: "2",
  },
});

export const budgetLineItem = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
    p: "3",
    borderRadius: "md",
    bg: "surface.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
  },
});

export const budgetLineName = cva({
  base: {
    fontSize: "sm",
    fontWeight: "medium",
    color: "text.primary",
  },
});

export const budgetLineAmount = cva({
  base: {
    fontSize: "sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const scheduleTable = cva({
  base: {
    width: "full",
    borderCollapse: "collapse",
    fontSize: "sm",
    fontVariantNumeric: "tabular-nums",
  },
});

/** The year by year table with its "Show all" button under it, at the table's start. */
export const yearSchedule = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "3" },
});

export const scheduleCell = cva({
  base: {
    py: "2",
    px: "3",
    textAlign: "left",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderColor: "border.subtle",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const scheduleHeaderCell = cva({
  base: {
    py: "2",
    px: "3",
    textAlign: "left",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderColor: "border.strong",
    color: "text.secondary",
    fontWeight: "semibold",
    fontSize: "xs",
  },
});

export const mutedNote = cva({
  base: {
    fontSize: "sm",
    color: "text.muted",
    fontVariantNumeric: "tabular-nums",
  },
});

/** The closed plan details' summary: its ages and pounds line up as figures. */
export const planDetailsSummaryText = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});

/** Holds the chart's place while its code loads: the title, its sentence, the key and the plot. */
export const chartPlaceholder = cva({
  base: { minHeight: { base: "300px", md: "380px" }, width: "100%" },
});
