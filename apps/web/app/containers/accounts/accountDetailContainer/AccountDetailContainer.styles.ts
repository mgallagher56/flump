import { cva } from "@repo/ui/styled-system/css";

export const notFound = cva({
  base: { color: "text.secondary", textStyle: "body.md" },
});

/**
 * Places the one quiet link to the page that owns this account's detail ("See your mortgage"). Its
 * look is the shared `Button variant="link"`; this only keeps it from stretching across the page.
 */
export const ownerLink = cva({
  base: { alignSelf: "flex-start" },
});

/** "Update balance" and "Edit" on one line; the open balance field wraps Edit under it if need be. */
export const balanceActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "12px" },
});
