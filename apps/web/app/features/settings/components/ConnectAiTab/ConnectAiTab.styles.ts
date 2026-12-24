import { cva } from "@repo/ui/styled-system/css";

/** The Imports button keeps its own width instead of stretching across the card. */
export const importsAction = cva({
  base: { display: "flex", alignItems: "flex-start" },
});

/** Settings and steps are read line by line, so on a wide page they stop at a readable width. */
export const readingWidth = cva({
  base: { width: "100%", maxWidth: "3xl" },
});
