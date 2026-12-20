import { cva } from "@repo/ui/styled-system/css";

/** The switch and its error under the day select, set apart by the card's own divider colour. */
export const reminderRow = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    paddingTop: "4",
  },
});
