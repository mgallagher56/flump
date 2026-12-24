import { cva } from "@repo/ui/styled-system/css";

export const section = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const heading = cva({
  base: { margin: 0, textStyle: "heading.md", color: "text.primary" },
});

export const help = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

/** The account's own fields, in line with its name rather than its tick box. */
export const fields = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    paddingInlineStart: "{sizes.touch}",
    paddingBlock: "8px",
    maxWidth: "440px",
    fontWeight: "normal",
  },
});

/** An account with nothing to tick: its name sits where the others' names do. */
export const plainName = cva({
  base: { paddingInlineStart: "{sizes.touch}", paddingTop: "8px", textStyle: "body.md" },
});

export const plainNotes = cva({
  base: {
    margin: 0,
    paddingInlineStart: "{sizes.touch}",
    textStyle: "body.sm",
    color: "text.secondary",
  },
});

export const buttons = cva({
  base: { display: "flex", flexWrap: "wrap", columnGap: "8px", paddingInlineStart: "36px" },
});
