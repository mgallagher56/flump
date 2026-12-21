import { cva } from "@repo/ui/styled-system/css";

export const visitCountToggle = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "2" },
});

export const visitCountStatus = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});
