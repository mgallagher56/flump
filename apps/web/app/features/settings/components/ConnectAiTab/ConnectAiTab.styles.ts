import { cva } from "@repo/ui/styled-system/css";

/** The Imports button keeps its own width instead of stretching across the card. */
export const importsAction = cva({
  base: { display: "flex", alignItems: "flex-start" },
});
