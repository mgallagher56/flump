import { cva } from "@repo/ui/styled-system/css";

export const bar = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
  },
});

export const brand = cva({ base: { display: "flex", alignItems: "center", gap: "4" } });

export const barActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "3" },
});
