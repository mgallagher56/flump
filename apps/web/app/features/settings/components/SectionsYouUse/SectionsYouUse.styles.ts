import { cva } from "@repo/ui/styled-system/css";

/** The opt-in switches, one under another. */
export const sectionsSwitches = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});
