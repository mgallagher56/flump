import { sva } from "@repo/ui/styled-system/css";

export const planList = sva({
  className: "plan-list",
  slots: ["unchanged", "list", "plan", "head", "link", "changes", "edited"],
  base: {
    unchanged: { margin: 0, textStyle: "body.md", color: "text.secondary" },
    list: {
      display: "flex",
      flexDirection: "column",
      gap: "3",
      margin: 0,
      padding: 0,
      listStyle: "none",
    },
    plan: { display: "flex", flexDirection: "column", gap: "2" },
    head: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "3" },
    link: {
      color: "text.primary",
      textDecoration: "none",
      overflowWrap: "anywhere",
      _hover: { color: "primary" },
    },
    changes: {
      display: "flex",
      flexDirection: "column",
      gap: "1",
      margin: 0,
      padding: 0,
      listStyle: "none",
      textStyle: "body.md",
      color: "text.primary",
      fontVariantNumeric: "tabular-nums",
      overflowWrap: "anywhere",
    },
    edited: {
      margin: 0,
      textStyle: "body.sm",
      color: "text.secondary",
      fontVariantNumeric: "tabular-nums",
    },
  },
});
