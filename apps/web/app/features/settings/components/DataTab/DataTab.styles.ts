import { cva } from "@repo/ui/styled-system/css";

/** The desktop grid's width (as the prototype's): from here the four sections sit two by two. */
const DESKTOP = "@media (min-width: 62rem)";

/**
 * The Data tab (prototype r4 section 10): download beside privacy, then the two delete actions
 * together on their own row below a strong divider (D3). The tab places its own sections only;
 * each draws itself compact through its `compact` prop (`compactSection`, `compactCard`).
 */
export const dataGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "page.section",
    minWidth: 0,
    [DESKTOP]: {
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      gridTemplateAreas: '"export privacy" "reset delete"',
      columnGap: "6",
      rowGap: "5",
      alignItems: "start",
    },
    "& > section": { margin: "0" },
    "& > :is(#settings-reset-data, #delete-account-section)": {
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border.strong",
      paddingTop: "4.5",
    },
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
