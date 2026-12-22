import { cva } from "@repo/ui/styled-system/css";

/** The two phone sections, then the grid of the rest, 24px apart (prototype r4 rhythm). */
export const generalStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "6", minWidth: 0 },
});
