import { cva } from "@repo/ui/styled-system/css";

/** The card's parts, stacked. */
export const childBenefitBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

/** The two fields side by side where there is room; their hints run to different lengths. */
export const childBenefitForm = cva({
  base: {
    display: "grid",
    gap: "4",
    gridTemplateColumns: { base: "1fr", md: "repeat(2, minmax(0, 1fr))" },
    alignItems: "start",
  },
});

/** A field with what belongs under it: Save under the number, a note under the income. */
export const childBenefitField = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "stretch", gap: "2", minWidth: 0 },
});

export const childBenefitSave = cva({
  base: { alignSelf: "flex-start" },
});

/** Quiet lines: rates and dates sit in the text, so numerals stay tabular. */
export const childBenefitText = cva({
  base: {
    display: "block",
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const childBenefitWorkingList = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

export const childBenefitLink = cva({
  base: {
    textStyle: "body.sm",
    color: "primary",
    textDecoration: "underline",
    textUnderlineOffset: "2px",
    alignSelf: "flex-start",
    _focusVisible: { outlineWidth: "2px", outlineStyle: "solid", outlineColor: "border.focusRing" },
  },
});

export const numericField = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});
