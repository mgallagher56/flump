import { cva } from "@repo/ui/styled-system/css";

export const retirementViewStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "page.section",
    minWidth: 0,
  },
});

export const membersGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: "4",
    minWidth: 0,
  },
  variants: {
    columns: {
      1: { gridTemplateColumns: "1fr" },
      2: { gridTemplateColumns: { base: "1fr", md: "1fr 1fr" } },
    },
  },
  defaultVariants: {
    columns: 1,
  },
});

export const memberCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    minWidth: 0,
  },
});

export const memberHeader = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: "3",
  },
});

export const memberTitle = cva({
  base: { textStyle: "label.md", color: "text.primary", margin: 0 },
});

export const memberAge = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
  },
});

export const caseList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
  },
});

export const caseRow = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: "4",
    paddingBlock: "2.5",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: "0" },
  },
});

export const caseLabel = cva({
  base: { textStyle: "body.md", color: "text.primary", margin: 0 },
});

export const caseValue = cva({
  base: {
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
    margin: 0,
  },
});

export const statePensionRow = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: "4",
    paddingTop: "3",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border",
  },
});

export const statePensionLabel = cva({
  base: { textStyle: "label.sm", color: "text.secondary", margin: 0 },
});

export const combinedTable = cva({
  base: {
    width: "100%",
    borderCollapse: "collapse",
    fontVariantNumeric: "tabular-nums",
  },
});

export const combinedHeaderCell = cva({
  base: {
    textStyle: "label.sm",
    color: "text.secondary",
    textAlign: "left",
    paddingBlock: "2",
    paddingInlineEnd: "4",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border",
  },
});

export const combinedCell = cva({
  base: {
    textStyle: "body.md",
    color: "text.primary",
    paddingBlock: "2.5",
    paddingInlineEnd: "4",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    fontVariantNumeric: "tabular-nums",
  },
});

export const combinedRowHeaderCell = cva({
  base: {
    textStyle: "body.md",
    color: "text.primary",
    textAlign: "left",
    paddingBlock: "2.5",
    paddingInlineEnd: "4",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    fontVariantNumeric: "tabular-nums",
  },
});

export const noteText = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const sectionNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", marginTop: "3", marginBottom: 0 },
});

export const targetCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
  },
});

export const targetSummary = cva({
  base: {
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
  },
});

export const targetForm = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    maxWidth: "24rem",
  },
});

export const fieldGroup = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1.5",
  },
});

export const fieldLabel = cva({
  base: { textStyle: "label.sm", color: "text.primary" },
});

export const targetActions = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "3",
  },
});

export const householdFooter = cva({
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4" },
});
