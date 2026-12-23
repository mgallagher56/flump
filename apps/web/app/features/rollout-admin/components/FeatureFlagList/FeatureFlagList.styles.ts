import { cva } from "@repo/ui/styled-system/css";

/** A short list: the areas sit closer than the sections of a page. */
export const flagList = cva({
  base: { display: "flex", flexDirection: "column", gap: "5" },
});
