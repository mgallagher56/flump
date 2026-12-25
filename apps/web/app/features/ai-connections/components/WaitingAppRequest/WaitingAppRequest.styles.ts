import { cva } from "@repo/ui/styled-system/css";

/** As Home's notice (`WaitingAppRow`); a long app name breaks inside the box. */
export const requestText = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    fontVariantNumeric: "tabular-nums",
    overflowWrap: "anywhere",
  },
});
