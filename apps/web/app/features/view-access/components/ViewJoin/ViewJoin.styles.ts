import { cva } from "@repo/ui/styled-system/css";

/** One card, a reading width wide. */
export const card = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    maxWidth: "36rem",
    width: "100%",
    marginInline: "auto",
    // A link keeps its own width in the column.
    "& > a": { alignSelf: "flex-start" },
  },
});

export const words = cva({
  base: { display: "flex", flexDirection: "column", gap: "1", overflowWrap: "anywhere" },
});

export const points = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    margin: 0,
    paddingInlineStart: "5",
    listStyle: "disc",
    textStyle: "body.md",
    color: "text.secondary",
  },
});

export const actions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "3" },
});
