import { cva } from "@repo/ui/styled-system/css";

/** What the download came to, under the row; no space of its own while there is nothing to say. */
export const exportMessage = cva({
  base: { "&:not(:has(p))": { position: "absolute" } },
});
