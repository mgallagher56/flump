import { sva } from "@repo/ui/styled-system/css";

export const tryResult = sva({
  className: "plan-try-result",
  slots: ["root", "label", "words"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "1" },
    label: { textStyle: "label.sm", color: "text.secondary" },
    words: { textStyle: "body.md", color: "text.primary", fontVariantNumeric: "tabular-nums" },
  },
});
