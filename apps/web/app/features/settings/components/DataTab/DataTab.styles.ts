import { cva } from "@repo/ui/styled-system/css";

/** From here the tab has two columns; the width the sections need to sit side by side. */
const DESKTOP = "@media (min-width: 62rem)";

/**
 * The Data tab: the three short sections (download, then the two delete actions together) in one
 * column, with the long privacy section beside them. On a phone they stack in the page's own order,
 * so the delete actions come last.
 */
export const dataGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "page.section",
    minWidth: 0,
    [DESKTOP]: {
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      gridTemplateAreas: '"export privacy" "reset privacy" "delete privacy"',
      alignItems: "start",
    },
    "& > section": { margin: "0" },
    "& > #export-data-section": { [DESKTOP]: { gridArea: "export" } },
    "& > #settings-privacy-choices": { [DESKTOP]: { gridArea: "privacy" } },
    "& > #settings-reset-data": { [DESKTOP]: { gridArea: "reset" } },
    "& > #delete-account-section": { [DESKTOP]: { gridArea: "delete" } },
  },
});

export const wipeList = cva({
  base: { paddingLeft: "5", listStyle: "disc", display: "flex", flexDirection: "column", gap: "1" },
});

export const dialogBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});
