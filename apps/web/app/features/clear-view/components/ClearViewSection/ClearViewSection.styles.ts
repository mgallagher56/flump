import { cva } from "@repo/ui/styled-system/css";

export const section = cva({
  base: { minWidth: 0, breakInside: "avoid" },
});

export const sectionHead = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: "4",
    borderBottomWidth: "2px",
    borderBottomStyle: "solid",
    borderBottomColor: "text.primary",
    paddingBottom: "2",
  },
});

export const onScreenOnly = cva({ base: { _print: { display: "none" } } });

export const list = cva({ base: { listStyle: "none", margin: 0, padding: 0 } });

export const line = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: "4",
    paddingBlock: "3",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    textStyle: "body.lg",
    color: "text.primary",
    breakInside: "avoid",
  },
  variants: { total: { true: { borderBottomWidth: "0", fontWeight: "semibold" } } },
});

export const lineName = cva({
  // A long note wraps beside the amount; only a very wide amount goes under the name.
  base: { flex: "1 1 9rem", minWidth: 0, overflowWrap: "anywhere" },
});

export const lineAmount = cva({
  base: { marginInlineStart: "auto", fontVariantNumeric: "tabular-nums", textAlign: "end" },
});

export const lineNote = cva({
  base: {
    display: "block",
    textStyle: "body.sm",
    color: "text.muted",
    fontVariantNumeric: "tabular-nums",
  },
});

export const emptyLine = cva({
  base: { margin: 0, paddingBlock: "3", textStyle: "body.lg", color: "text.secondary" },
});

export const subheading = cva({
  base: { margin: 0, paddingTop: "4", textStyle: "label.md", color: "text.secondary" },
});
