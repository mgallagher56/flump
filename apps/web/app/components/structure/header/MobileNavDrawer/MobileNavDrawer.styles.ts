import { cva } from "@repo/ui/styled-system/css";

/** Signed out, the drawer's foot holds the sign-in links. */
export const footerRow = cva({
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "3" },
});
