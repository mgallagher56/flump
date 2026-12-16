import { cva } from "@repo/ui/styled-system/css";

/** The prompt's sentence: it may quote a free-plan limit, so its figures line up. */
export const promptText = cva({
  base: { margin: 0, fontVariantNumeric: "tabular-nums" },
});
