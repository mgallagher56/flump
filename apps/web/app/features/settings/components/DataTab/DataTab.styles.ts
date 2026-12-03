import { cva } from "@repo/ui/styled-system/css";

export const dataGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "page.section",
    minWidth: 0,
    "@media (min-width: 62rem)": {
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      gridTemplateAreas: '"export privacy" "reset delete"',
      columnGap: "6",
      rowGap: "6",
      alignItems: "stretch",
    },
    "& > #export-data-section": {
      "@media (min-width: 62rem)": { gridArea: "export" },
    },
    "& > #settings-privacy-choices": {
      "@media (min-width: 62rem)": { gridArea: "privacy" },
    },
    "& > #settings-reset-data": {
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border.strong",
      paddingTop: "6",
      "@media (min-width: 62rem)": { gridArea: "reset" },
    },
    "& > #delete-account-section": {
      "@media (min-width: 62rem)": {
        gridArea: "delete",
        borderTopWidth: "1px",
        borderTopStyle: "solid",
        borderTopColor: "border.strong",
        paddingTop: "6",
      },
    },
    "& [data-card]": {
      alignItems: "flex-start",
    },
  },
});

export const wipeList = cva({
  base: { paddingLeft: "5", listStyle: "disc", display: "flex", flexDirection: "column", gap: "1" },
});

export const dialogBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});
