import { cva } from "@repo/ui/styled-system/css";

export const inboxRoot = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

/** The status filter: a short select, not the full width of the page. */
export const inboxFilter = cva({
  base: { maxWidth: { base: "100%", sm: "xs" } },
});

export const inboxList = cva({
  base: {
    listStyle: "none",
    margin: "0",
    padding: "0",
    display: "flex",
    flexDirection: "column",
    gap: "4",
  },
});

export const inboxEmpty = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: "0" },
});
