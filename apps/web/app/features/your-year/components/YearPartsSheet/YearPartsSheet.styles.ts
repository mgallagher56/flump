import { cva } from "@repo/ui/styled-system/css";

export const sheetBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

export const sheetRule = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const partList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "1",
  },
});
