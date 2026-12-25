import { cva } from "@repo/ui/styled-system/css";

export const picker = cva({
  base: { display: "grid", gap: "4", justifyItems: "start" },
});

export const note = cva({ base: { textStyle: "body.sm", color: "text.secondary", margin: 0 } });
