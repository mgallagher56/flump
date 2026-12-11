import { cva } from "@repo/ui/styled-system/css";

/** The dialog's content: the shared Dialog sets width, height and scrolling; this sets the gap. */
export const sendFeedbackDialogBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});
