import { cva } from "@repo/ui/styled-system/css";

/** The note's own card: the standard grain every section card draws. */
export const reportItem = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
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

export const reportForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

/** The note as sent beside the owner's public summary: side by side from md up. */
export const reportSummaryGrid = cva({
  base: {
    display: "grid",
    gap: "3",
    alignItems: "start",
    gridTemplateColumns: { base: "1fr", md: "repeat(2, minmax(0, 1fr))" },
  },
});

export const reportNote = cva({
  base: { display: "flex", flexDirection: "column", gap: "1.5" },
});

/** Matches the field labels beside it. */
export const reportNoteLabel = cva({
  base: { textStyle: "label.md", color: "text.primary", fontWeight: "semibold", margin: "0" },
});

/** The public summary: a multi-line field drawn like the shared TextInput. */
export const reportSummaryField = cva({
  base: {
    display: "block",
    width: "100%",
    minHeight: "32",
    resize: "vertical",
    px: "density.controlPadX",
    py: "density.controlPadY",
    backgroundColor: "surface.subtle",
    borderWidth: "1.5px",
    borderStyle: "solid",
    borderColor: "border.input",
    borderRadius: "lg",
    color: "text.primary",
    textStyle: "body.md",
    _motionSafe: {
      transitionProperty: "border-color, background-color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
    _hover: { borderColor: "border.strong" },
    _placeholder: { color: "text.muted" },
    _focusVisible: {
      backgroundColor: "surface.card",
      borderColor: "border.focusRing",
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "border.focusRing",
      outlineOffset: "1px",
    },
  },
});

/** Make GitHub issue before a summary exists: looks off but stays focusable (aria-disabled). */
export const reportIssueIdle = cva({
  base: { color: "text.muted", cursor: "not-allowed" },
});

/** "Saved" beside the button, until something changes again. */
export const reportSaved = cva({ base: { textStyle: "body.sm", color: "text.secondary" } });
