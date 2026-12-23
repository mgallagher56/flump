import { cva } from "@repo/ui/styled-system/css";

export const footerBottom = cva({ base: { display: "grid", gap: "4" } });

/** The stores' trademark credit: the smallest, quietest line in the footer. */
export const footerTrademarks = cva({
  base: { margin: "0", maxWidth: "48rem", fontSize: "xs", lineHeight: "normal" },
});
