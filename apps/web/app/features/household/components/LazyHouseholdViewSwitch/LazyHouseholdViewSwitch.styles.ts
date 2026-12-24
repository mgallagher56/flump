import { cva } from "@repo/ui/styled-system/css";

/** As tall as the switch: a small tab, or the touch size, in its track's 6px of padding and edge. */
export const switchPlace = cva({
  base: {
    minHeight: "38px",
    marginBottom: "4",
    "@media (pointer: coarse)": { minHeight: "50px" },
  },
});
