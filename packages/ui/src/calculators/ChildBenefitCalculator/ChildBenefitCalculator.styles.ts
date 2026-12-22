import { cva } from "../../../styled-system/css";

/** The tool's card: one bordered surface holding the header (unless embedded) and the split. */
export const childBenefitRoot = cva({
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

export const childBenefitHeader = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

export const childBenefitTitle = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: "0" },
});

export const childBenefitIntro = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: "0", maxWidth: "70ch" },
});

export const childBenefitControls = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: "0" },
});

/** Right column: the figures, the sign-up button, the working, then the one notice. */
export const childBenefitContent = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: "0" },
});

export const childBenefitBadges = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "2" },
});

/** Child Benefit, its charge, then what is left, one under the other. */
export const childBenefitOutcomes = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "3",
    fontVariantNumeric: "tabular-nums",
  },
});

export const childBenefitCta = cva({
  base: { alignSelf: { base: "stretch", sm: "flex-start" }, gap: "2" },
});

/** "None" in place of a figure, for a charge that is nothing. */
export const childBenefitOutcomeText = cva({
  base: { textStyle: "numeric.lg", color: "text.primary" },
});

/** Plain sentences: the working and the lines beside the figures. */
export const childBenefitNote = cva({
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
  },
});

export const childBenefitLink = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    "@media (pointer: coarse)": { minHeight: "touch" },
    color: "primary",
    textDecoration: "underline",
    _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
  },
});
