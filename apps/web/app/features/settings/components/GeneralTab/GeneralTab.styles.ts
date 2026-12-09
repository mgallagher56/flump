import { cva } from "@repo/ui/styled-system/css";

/** The section grid, then the compact Motion card 24px under it (prototype r4 rhythm). */
export const generalStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "6", minWidth: 0 },
});
