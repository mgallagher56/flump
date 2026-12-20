import { cva } from "@repo/ui/styled-system/css";

/** The dialog's body: the choices, then the add-an-estimate line when the home has no value. */
export const editBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0 },
});
