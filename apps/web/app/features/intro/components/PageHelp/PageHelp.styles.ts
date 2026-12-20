import { sva } from "@repo/ui/styled-system/css";

/**
 * "How this page works": one narrow column (Marc, 18 Dec 2026), an area's example picture above its
 * heading and points where it has one. The page's name sits in the header row (Marc, 20 Dec 2026).
 */
export const pageHelpRecipe = sva({
  slots: ["dialog", "body"],
  base: {
    dialog: {},
    body: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0 },
  },
});
