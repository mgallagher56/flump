import { cva } from "@repo/ui/styled-system/css";

/** Two short fields side by side, one above the other on a phone. */
export const fieldPair = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
    gap: "4",
    alignItems: "start",
  },
});
