import { cva } from "@repo/ui/styled-system/css";

export const accountsViewStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "page.section",
    minWidth: 0,
  },
});

export const groupsGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", lg: "1fr 1fr" },
    gap: "page.section",
    minWidth: 0,
  },
});

export const groupFooter = cva({
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4" },
});

export const groupNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});
