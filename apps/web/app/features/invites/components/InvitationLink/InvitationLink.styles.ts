import { cva } from "@repo/ui/styled-system/css";

export const linkStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const linkActions = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "3" },
});
