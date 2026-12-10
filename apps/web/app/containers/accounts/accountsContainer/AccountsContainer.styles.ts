import { cva } from "@repo/ui/styled-system/css";

/** On a phone the check-in button sits under the totals instead of in the header. */
export const phoneOnly = cva({
  base: { display: { base: "flex", md: "none" }, flexDirection: "column", minWidth: 0 },
});

export const emptyWrap = cva({
  base: { display: "flex", justifyContent: "center", minWidth: 0 },
});
