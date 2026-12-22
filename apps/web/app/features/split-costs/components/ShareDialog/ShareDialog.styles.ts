import { cva } from "@repo/ui/styled-system/css";

export const shareStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const shareText = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: 0 },
});

export const shareRow = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column", sm: "row" },
    alignItems: "stretch",
    gap: "2",
  },
});

export const shareInput = cva({ base: { flex: "1", minWidth: 0 } });
