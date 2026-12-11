import { cva } from "@repo/ui/styled-system/css";

export const reportItem = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    paddingY: "4",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: "0" },
  },
});

export const reportHeader = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "2" },
});

export const reportKind = cva({
  base: { textStyle: "label.md", color: "text.primary" },
});

/** Date, source, platform and version: small and in tabular figures. */
export const reportMeta = cva({
  base: { textStyle: "body.sm", color: "text.secondary", fontVariantNumeric: "tabular-nums" },
});

/** The sender's sign-in email: long ones wrap rather than widen the row. */
export const reportSender = cva({
  base: { textStyle: "body.sm", color: "text.primary", overflowWrap: "anywhere", margin: "0" },
});

/** The note as typed: line breaks kept, long words wrapped. */
export const reportMessage = cva({
  base: {
    textStyle: "body.md",
    color: "text.primary",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    margin: "0",
  },
});

export const reportControls = cva({
  base: {
    display: "grid",
    gap: "3",
    gridTemplateColumns: { base: "1fr", md: "repeat(2, minmax(0, 1fr))" },
  },
});

export const reportActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
});

export const reportLinksForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});
