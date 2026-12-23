import { cva } from "@repo/ui/styled-system/css";

/**
 * A block, never a flex or inline parent: the tabs contain their own width (`tabsScroller`), so
 * inside anything that sizes them by content they are drawn 0px wide and cannot be seen or pressed.
 */
export const switchBar = cva({
  base: { display: "block", marginBottom: "4" },
});
