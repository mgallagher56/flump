import { cva } from "@repo/ui/styled-system/css";

/** The height the years are drawn at. */
export const yearBarsFrame = cva({
  base: { height: { base: "200px", md: "280px" }, minWidth: 0 },
});
