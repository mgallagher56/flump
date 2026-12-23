import { cva } from "@repo/ui/styled-system/css";

export const offerCard = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "4" },
});

export const offerText = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: 0 },
});

export const benefitList = cva({
  base: {
    textStyle: "body.md",
    color: "text.secondary",
    display: "flex",
    flexDirection: "column",
    gap: "1",
    listStyle: "disc",
    margin: 0,
    paddingInlineStart: "5",
  },
});

export const offerActions = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column", sm: "row" },
    // On a phone the two buttons are one under the other, each the card's width.
    alignSelf: { base: "stretch", sm: "auto" },
    gap: { base: "2", sm: "3" },
  },
});
