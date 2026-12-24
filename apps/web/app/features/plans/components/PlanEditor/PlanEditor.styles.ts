import { sva } from "@repo/ui/styled-system/css";

export const planEditor = sva({
  className: "plan-editor",
  slots: ["controls", "part", "note", "save"],
  base: {
    controls: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
    part: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
    note: { margin: 0, textStyle: "body.md", color: "text.secondary" },
    save: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "3" },
  },
});
