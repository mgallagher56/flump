import { cva } from "@repo/ui/styled-system/css";

/**
 * The Data tab: the three short sections (download, then the two delete actions together) in one
 * column, with the long privacy section beside them. On a phone they stack in the page's own order,
 * so the delete actions come last. The rows are the heading and card of each section on the left
 * (`sharedHeadingRows`); the last takes what the privacy section needs beyond them.
 */
export const dataGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" },
    gridTemplateRows: { lg: "repeat(6, auto) 1fr" },
    gap: "page.section",
    minWidth: 0,
    "& > section": { margin: "0", gridColumn: { lg: "1" } },
    "& > #settings-privacy-choices": { gridColumn: { lg: "2" }, gridRow: { lg: "1 / span 7" } },
  },
});

export const wipeList = cva({
  base: { paddingLeft: "5", listStyle: "disc", display: "flex", flexDirection: "column", gap: "1" },
});

export const dialogBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});
