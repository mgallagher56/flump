import { cva } from "@repo/ui/styled-system/css";

export const entryForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "16px" },
});

export const entryNote = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});
