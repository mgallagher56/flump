import { sva } from "@repo/ui/styled-system/css";

export const yearlyBills = sva({
  slots: ["root", "setAside", "label", "note", "group", "heading"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "6" },
    setAside: { display: "flex", flexDirection: "column", gap: "1" },
    label: { m: "0", textStyle: "label.md", color: "text.secondary" },
    note: {
      m: "0",
      textStyle: "body.sm",
      color: "text.secondary",
      fontVariantNumeric: "tabular-nums",
    },
    group: { display: "flex", flexDirection: "column", gap: "1" },
    heading: { m: "0", textStyle: "label.md", color: "text.primary" },
  },
});
