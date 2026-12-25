import { cva } from "@repo/ui/styled-system/css";

export const tickLine = cva({ base: { display: "flex", alignItems: "flex-start", gap: "2.5" } });

export const tick = cva({
  base: { display: "inline-flex", flexShrink: 0, marginTop: "1", color: "primary" },
});
