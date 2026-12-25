import { cva } from "@repo/ui/styled-system/css";

/** Two or three facts under the figure, the words at one end and the amount at the other. */
export const cardRows = cva({ base: { margin: 0, marginTop: "3" } });

export const cardRow = cva({
  base: {
    display: "flex",
    // In a narrow card the amount goes under its words, which are never broken to make room.
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: "3",
    textStyle: "body.sm",
  },
});

export const rowWords = cva({ base: { color: "text.muted", overflowWrap: "anywhere" } });

export const rowAmount = cva({ base: { margin: 0, whiteSpace: "nowrap" } });
