import { cva } from "@repo/ui/styled-system/css";

/** One of Home's chart cards. A narrow page shows every chart full width. */
export const chartCard = cva({
  base: { display: "flex", flexDirection: "column", position: "relative", minWidth: 0 },
  variants: {
    width: {
      half: {},
      full: { gridColumn: "1 / -1" },
    },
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
