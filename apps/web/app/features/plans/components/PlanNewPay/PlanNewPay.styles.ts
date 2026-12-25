import { cva } from "@repo/ui/styled-system/css";

export const payResult = cva({
  base: { display: "flex", flexDirection: "column", gap: "3", minWidth: 0 },
});

export const payNote = cva({ base: { margin: 0, textStyle: "body.sm", color: "text.secondary" } });

export const payLink = cva({
  base: { color: "text.primary", textDecoration: "underline", textUnderlineOffset: "2px" },
});

export const payTable = cva({ base: { "--table-cell-px": { mdDown: "8px" } } });
