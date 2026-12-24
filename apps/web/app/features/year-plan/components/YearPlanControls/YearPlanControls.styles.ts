import { cva } from "@repo/ui/styled-system/css";

export const controls = cva({
  base: { display: "flex", flexDirection: "column", gap: "3", minWidth: 0 },
});

export const controlsRow = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column", md: "row" },
    alignItems: { base: "stretch", md: "flex-end" },
    flexWrap: "wrap",
    gap: "4",
  },
});

export const startField = cva({ base: { width: "100%", maxWidth: { md: "280px" } } });

export const controlsHint = cva({
  base: { margin: "0", textStyle: "body.sm", color: "text.secondary" },
});
