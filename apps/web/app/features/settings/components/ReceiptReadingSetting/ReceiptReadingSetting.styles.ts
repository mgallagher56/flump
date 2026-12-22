import { sva } from "@repo/ui/styled-system/css";

/** The receipt reading switch in the privacy card, with its saved or failed line under it. */
export const receiptReadingSettingRecipe = sva({
  slots: ["root", "message"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "2" },
    message: {
      margin: 0,
      textStyle: "body.sm",
      color: "text.secondary",
      _empty: { display: "none" },
    },
  },
});
