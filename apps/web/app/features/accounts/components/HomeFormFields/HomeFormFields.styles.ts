import { cva } from "@repo/ui/styled-system/css";

/** One titled group of the combined home form: a fieldset with no frame (the account form's). */
export const homeSection = cva({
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

/** The group's heading, the fieldset's legend. */
export const homeSectionLegend = cva({
  base: {
    // Laid out under the section's rule, not drawn on it: see the Add account form's legend.
    float: "left",
    width: "100%",
    padding: 0,
    margin: 0,
    textStyle: "heading.sm",
    color: "text.primary",
  },
});

/** A smaller heading inside the ownership group, when the property and mortgage differ. */
export const homeSubheading = cva({
  base: { margin: 0, textStyle: "label.md", color: "text.primary" },
});

/** Two short fields side by side (years and months), stacked on a phone. */
export const homeFieldPair = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", sm: "1fr 1fr" },
    gap: "4",
    minWidth: 0,
  },
});

/** A fact about what saving does, never an error. */
export const homeNote = cva({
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

/** The quiet "Delete the mortgage" action, at the end of the mortgage group. */
export const homeDeleteMortgageRow = cva({
  base: { display: "flex", justifyContent: "flex-start" },
});
