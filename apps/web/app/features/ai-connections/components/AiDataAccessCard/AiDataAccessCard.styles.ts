import { cva } from "@repo/ui/styled-system/css";

/** The data set switches, one under another. */
export const dataSetList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
    border: "none",
    margin: 0,
    padding: 0,
  },
});

/** The group's name above the switches. */
export const dataSetLegend = cva({
  base: { textStyle: "label.md", color: "text.primary", padding: 0, marginBottom: "3" },
});

/** The names and details switch, set apart from the data sets by a rule. */
export const detailsBlock = cva({
  base: {
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    paddingTop: "4",
    minWidth: 0,
  },
});

/** The confirm dialog's two paragraphs. */
export const dialogBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "3", margin: 0 },
});
