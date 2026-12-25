import { cva } from "@repo/ui/styled-system/css";

export const workPictures = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

/** Beside the plans from lg, where the words leave half the row empty. */
export const orbs = cva({
  base: {
    display: { base: "none", lg: "flex" },
    alignItems: "center",
    justifyContent: "center",
    gap: "6",
  },
});
