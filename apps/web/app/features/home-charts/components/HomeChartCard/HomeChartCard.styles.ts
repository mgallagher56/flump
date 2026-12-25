import { cva } from "@repo/ui/styled-system/css";

/** One of Home's chart cards, as tall as its place on the page. */
export const chartCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gridRow: "1 / -1",
    position: "relative",
    minWidth: 0,
  },
});

export const cardStamp = cva({
  base: {
    position: "absolute",
    insetInlineStart: { base: "4", md: "5" },
    top: { base: "4", md: "5" },
  },
});

export const cardOptions = cva({
  base: { position: "absolute", insetInlineEnd: "2", top: "2", zIndex: "1" },
});
