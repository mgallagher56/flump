import { cva } from "@repo/ui/styled-system/css";

export const shown = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "5",
    minWidth: 0,
    overflowWrap: "anywhere",
    "& > a": { alignSelf: "flex-start" },
  },
});

/** What somebody can see, as a plain list. */
export const sees = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    margin: 0,
    paddingBlock: "2",
    paddingInlineStart: "5",
    listStyle: "disc",
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});
