import { cva } from "@repo/ui/styled-system/css";

/**
 * The form: its titled sections, a wider gap between them than between their fields, each after
 * the first under a quiet rule.
 */
export const sectionStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6",
    minWidth: 0,
    "& > fieldset + fieldset": {
      paddingTop: "6",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border.subtle",
    },
  },
});

/**
 * One titled group of fields (`accountFormSections`): a fieldset with no frame, so a screen reader
 * says the legend before each field in it.
 */
export const formSection = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    minWidth: 0,
    margin: 0,
    padding: 0,
    border: "none",
  },
});

/**
 * The section's heading, the fieldset's legend. A browser draws a legend on its fieldset's top
 * border, which put the section's rule through the heading and its top padding under it. A floated
 * legend is laid out as the section's first item instead, under the rule and the padding.
 */
export const formSectionLegend = cva({
  base: {
    float: "left",
    width: "100%",
    padding: 0,
    margin: 0,
    textStyle: "heading.sm",
    color: "text.primary",
  },
});

/** Two short fields side by side (years and months), stacked on a phone. */
export const fieldPair = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", sm: "1fr 1fr" },
    gap: "4",
    minWidth: 0,
  },
});

export const saveError = cva({
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    margin: 0,
    paddingX: "12px",
    paddingY: "8px",
    textStyle: "body.sm",
    color: "status.danger.text",
    backgroundColor: "status.danger.bg",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "status.danger.border",
    borderRadius: "md",
  },
});

/** The delete question's consequence, in the Edit dialog's body while it asks. */
export const deleteConsequence = cva({
  base: { margin: 0, textStyle: "body.md", color: "text.secondary" },
});

/** Neutral UK joint-debt liability notice shown when a mortgage or debt is marked joint. */
export const jointNotice = cva({
  base: {
    margin: 0,
    paddingX: "12px",
    paddingY: "8px",
    textStyle: "body.sm",
    color: "text.secondary",
    backgroundColor: "surface.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    borderRadius: "md",
  },
});
