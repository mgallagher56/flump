import { cva } from "@repo/ui/styled-system/css";

export const stack = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0 },
});

export const accessList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
});

export const accessCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const accessWords = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    minWidth: 0,
    overflowWrap: "anywhere",
  },
});

export const rowActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "3" },
});
