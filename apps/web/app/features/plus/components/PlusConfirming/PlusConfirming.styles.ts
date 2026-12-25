import { cva } from "@repo/ui/styled-system/css";

export const plusConfirming = cva({
  base: { minWidth: 0, borderRadius: "md" },
});

export const actions = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "2" },
});
