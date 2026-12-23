import { cva } from "@repo/ui/styled-system/css";

/** The three tab pickers: side by side where there is room, stacked on a phone. */
export const slotGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: {
      base: "minmax(0, 1fr)",
      sm: "repeat(3, minmax(0, 1fr))",
      _besideMenu: "minmax(0, 1fr)",
    },
    gap: "4",
    minWidth: 0,
  },
});

export const slotsFooter = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "3" },
});
