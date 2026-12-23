import { cva } from "@repo/ui/styled-system/css";

/** The label box, then the button under it. */
export const createInviteFields = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "4" },
});

/** The label box keeps the form's full width. */
export const createInviteLabel = cva({ base: { width: "100%" } });
