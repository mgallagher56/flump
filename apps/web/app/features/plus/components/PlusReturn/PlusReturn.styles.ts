import { cva } from "@repo/ui/styled-system/css";

export const returnCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const returnText = cva({
  base: { display: "block", textStyle: "body.md", color: "text.primary", margin: 0 },
});

export const returnActions = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "3" },
});
