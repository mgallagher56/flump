import { cva } from "@repo/ui/styled-system/css";

export const emptyWrap = cva({
  base: { display: "flex", justifyContent: "center", minWidth: 0 },
});

/** The history link when only closed accounts are left, on the page's text edge. */
export const historyLink = cva({
  base: { alignSelf: "flex-start" },
});
