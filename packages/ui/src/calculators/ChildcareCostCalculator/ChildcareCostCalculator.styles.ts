import { cva } from "../../../styled-system/css";

/** The tool's card: one bordered surface holding the header (unless embedded) and the split. */
export const childcareRoot = cva({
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

export const childcareHeader = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

export const childcareTitle = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: "0" },
});

export const childcareIntro = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: "0", maxWidth: "70ch" },
});

/** Left column, and the support choices inside their drawer. */
export const childcareControls = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: "0" },
});

/** Right column: outcome, the sign-up button, the drawers, then the one notice. */
export const childcareContent = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: "0" },
});

export const childcareBadges = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "2" },
});

/** The month across the row, then the year under it. */
export const childcareOutcomes = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "3",
    fontVariantNumeric: "tabular-nums",
  },
});

export const childcareCta = cva({
  base: { alignSelf: { base: "stretch", sm: "flex-start" }, gap: "2" },
});

/** Words in place of a figure, before anything is entered. */
export const childcareOutcomeText = cva({
  base: { textStyle: "numeric.lg", color: "text.primary" },
});

/** Plain sentences: the working, the conditions and the lines beside the figures. */
export const childcareNote = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    margin: "0",
    minWidth: "0",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    "& p": { margin: "0" },
    "& ul": {
      listStyle: "disc",
      margin: "0",
      paddingLeft: "5",
      display: "flex",
      flexDirection: "column",
      gap: "1",
    },
  },
});

export const childcareSection = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

export const childcareSectionTitle = cva({
  base: { textStyle: "label.md", color: "text.primary", margin: "0" },
});

/** Under a support's name in the working, once it stops at its limit. */
export const childcareStepNote = cva({
  base: { display: "block", textStyle: "body.sm", fontSize: "xs", color: "text.secondary" },
});

export const childcareLink = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    "@media (pointer: coarse)": { minHeight: "touch" },
    color: "primary",
    textDecoration: "underline",
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});
