import { cva } from "@repo/ui/styled-system/css";

/** More room between the parts than on a page of the person's own figures. */
export const plusSections = cva({ base: { gap: "12" } });

export const plusCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const orderCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
    maxWidth: "3xl",
    marginInline: "auto",
  },
});

export const plusNote = cva({
  base: {
    textStyle: "body.md",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const endNote = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: 0, textAlign: "center" },
});
