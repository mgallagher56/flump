import { cva } from "@repo/ui/styled-system/css";

/** The tab's sections, 48px apart, as `tabStack` sets the other Settings tabs. */
export const generalStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "12", minWidth: 0 },
});
