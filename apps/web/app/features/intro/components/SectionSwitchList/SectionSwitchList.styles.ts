import { sva } from "@repo/ui/styled-system/css";

/** The section switches, one row each: the section's stamp, then the switch with its line. */
export const sectionSwitchListRecipe = sva({
  slots: ["list", "row", "switch", "newLabel", "noteRegion", "note"],
  base: {
    list: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" },
    row: {
      display: "flex",
      alignItems: "flex-start",
      gap: "3",
      paddingBlock: "3.5",
      "&:not(:first-child)": {
        borderTopWidth: "1px",
        borderTopStyle: "solid",
        borderTopColor: "border.subtle",
      },
      "&:first-child": { paddingTop: "0" },
      "&:last-child": { paddingBottom: "0" },
    },
    switch: { flex: "1 1 auto", minWidth: 0 },
    newLabel: { display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
    noteRegion: { display: "block" },
    note: {
      display: "block",
      marginTop: "2.5",
      padding: "3",
      borderRadius: "lg",
      backgroundColor: "surface.subtle",
      textStyle: "body.sm",
      color: "text.primary",
    },
  },
});
