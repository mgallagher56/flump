import { cva } from "@repo/ui/styled-system/css";

export const monthsRoot = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const monthsHead = cva({
  base: { display: "inline-flex", flexDirection: "column", alignItems: "flex-end", gap: "1" },
});

export const monthsTable = cva({
  base: { "--table-cell-px": { mdDown: "8px" } },
});
