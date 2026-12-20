import { cva } from "@repo/ui/styled-system/css";

export const householdViewStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "page.section",
    minWidth: 0,
  },
});

export const accountList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
  },
});

export const accountRow = cva({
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

export const accountInfo = cva({
  base: { display: "flex", flexDirection: "column", gap: "0.5", minWidth: 0 },
});

export const accountName = cva({
  base: { textStyle: "body.md", color: "text.primary", margin: 0 },
});

export const accountMeta = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const accountBalances = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "0.5",
    whiteSpace: "nowrap",
  },
});

export const accountFigure = cva({
  base: { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
});

export const accountShare = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
  },
});

export const householdNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const householdFooter = cva({
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4" },
});
