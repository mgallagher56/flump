import { cva } from "@repo/ui/styled-system/css";

/** On a phone the amount takes its own line, so the account's name beside it keeps its room. */
export const convertedFrom = cva({
  base: {
    display: "block",
    marginInlineStart: "auto",
    maxWidth: { base: "32", md: "none" },
    textStyle: "body.sm",
    textAlign: "end",
    whiteSpace: "normal",
    color: "text.secondary",
  },
});
