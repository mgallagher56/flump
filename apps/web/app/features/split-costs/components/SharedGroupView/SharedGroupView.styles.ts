import { cva } from "@repo/ui/styled-system/css";

export const nameList = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "3", listStyle: "none", margin: 0, padding: 0 },
});

export const figure = cva({ base: { fontVariantNumeric: "tabular-nums" } });

export const madeWith = cva({
  base: { textStyle: "body.sm", color: "text.secondary", textAlign: "center", margin: 0 },
});
