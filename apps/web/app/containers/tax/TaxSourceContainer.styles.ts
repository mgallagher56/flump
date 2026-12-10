import { cva } from "@repo/ui/styled-system/css";

export const pageRoot = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "page.section",
    width: "100%",
    minWidth: 0,
    paddingBottom: { base: "6", md: "12" },
  },
});

/** "Add income" and "Add expense", side by side, wrapping on a narrow screen. */
export const addActions = cva({
  base: { display: "inline-flex", flexWrap: "wrap", gap: "2" },
});

/** Header actions on the source page (tax year bar and invoicing link when self-employed). */
export const headerActions = cva({
  base: { display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
});

export const errorText = cva({
  base: { textStyle: "body.sm", color: "text.primary", margin: 0 },
});
