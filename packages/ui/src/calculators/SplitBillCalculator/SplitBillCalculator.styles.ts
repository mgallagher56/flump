import { cva } from "../../../styled-system/css";

/** The tool's card: one bordered surface holding the header (unless embedded) and the split. */
export const splitBillRoot = cva({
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

export const splitBillHeader = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});

export const splitBillTitle = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: "0" },
});

export const splitBillIntro = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: "0", maxWidth: "70ch" },
});

export const splitBillControls = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

export const splitBillContent = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "5",
    minWidth: "0",
    fontVariantNumeric: "tabular-nums",
  },
});

export const splitBillCta = cva({
  base: { alignSelf: { base: "stretch", sm: "flex-start" }, gap: "2" },
});
