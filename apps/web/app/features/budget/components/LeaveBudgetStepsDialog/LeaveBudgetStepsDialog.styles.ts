import { cva } from "@repo/ui/styled-system/css";

/** Holds the failure line between the description and the choices. */
export const leaveBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "2" },
});
