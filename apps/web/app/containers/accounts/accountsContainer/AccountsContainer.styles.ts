import { cva } from "@repo/ui/styled-system/css";

export const emptyWrap = cva({
  base: { display: "flex", justifyContent: "center", minWidth: 0 },
});
