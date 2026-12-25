import { cva } from "@repo/ui/styled-system/css";

/** The viewer's pages: one column under their own bar. */
export const page = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8",
    width: "100%",
    maxWidth: "1024px",
    marginInline: "auto",
  },
});

export const leaveRow = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "3",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    paddingTop: "6",
  },
});
