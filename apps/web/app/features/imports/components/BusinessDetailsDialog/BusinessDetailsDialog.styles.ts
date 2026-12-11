import { cva } from "@repo/ui/styled-system/css";

export const body = cva({
  base: { display: "flex", flexDirection: "column", gap: "8px", margin: 0 },
});

export const line = cva({
  base: { margin: 0 },
});

/** One table per change; staged text wraps and keeps its line breaks, as plain text only. */
export const fieldTable = cva({
  base: { minWidth: 0 },
});

export const valueText = cva({
  base: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
});
