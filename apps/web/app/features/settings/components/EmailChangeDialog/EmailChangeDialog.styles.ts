import { cva } from "@repo/ui/styled-system/css";

export const changeForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

export const note = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0, overflowWrap: "anywhere" },
});
