import { cva } from "@repo/ui/styled-system/css";

/** The plan, with a plan for two under it. */
export const planTab = cva({
  base: { display: "flex", flexDirection: "column", gap: "page.section", minWidth: 0 },
});
