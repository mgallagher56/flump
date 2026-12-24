import { sva } from "@repo/ui/styled-system/css";

export const twoLines = sva({
  slots: ["root", "title", "line"],
  base: {
    root: { display: "flex", flexDirection: "column", flex: "1", gap: "0.5", minWidth: 0 },
    title: { textStyle: "label.md", color: "text.primary" },
    line: { textStyle: "body.sm", color: "text.secondary", whiteSpace: "pre-line" },
  },
});
