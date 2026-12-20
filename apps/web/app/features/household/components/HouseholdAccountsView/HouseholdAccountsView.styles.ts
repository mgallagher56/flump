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
    gap: "6",
    minWidth: 0,
  },
});

export const groupList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
  },
});

export const groupRow = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "4",
    paddingBlock: "3",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: "0" },
  },
});

export const groupName = cva({
  base: { textStyle: "body.md", color: "text.primary", margin: 0 },
});

export const groupMeta = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const groupBalances = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "0.5",
    whiteSpace: "nowrap",
  },
});

export const groupFigure = cva({
  base: { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
});

export const groupShare = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
  },
});

export const groupFooter = cva({
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4" },
});

export const groupNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});
