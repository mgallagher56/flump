import { cva } from "@repo/ui/styled-system/css";

/**
 * Saved facts as a plain section, like "Your accounts" on savings (R2-8): a heading, the pots in
 * one card, then the salary facts. No outer card, so the section reads lighter than the zone.
 */
export const detailsRoot = cva({
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
});

export const buttonRow = cva({
  base: { display: "flex", gap: "8px" },
});

export const mutedNote = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.muted",
    fontVariantNumeric: "tabular-nums",
  },
});

export const editGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", sm: "repeat(3, minmax(0, 1fr))", _besideMenu: "1fr" },
    gap: "12px",
    padding: "16px",
    borderRadius: "lg",
    backgroundColor: "surface.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
  },
});

export const checkStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    gridColumn: { base: "auto", sm: "1 / -1" },
  },
});

export const factList = cva({
  base: { margin: 0, display: "flex", flexDirection: "column" },
});

export const factRow = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    rowGap: "0",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: "3",
    py: "1",
    textStyle: "body.md",
    color: "text.secondary",
    "&:not(:last-child)": {
      borderBottomWidth: "1px",
      borderBottomStyle: "solid",
      borderBottomColor: "border.subtle",
    },
    "& dt": { whiteSpace: "nowrap" },
    "& dd": { margin: 0, textAlign: "right" },
  },
});

export const factValue = cva({
  base: {
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
    fontWeight: "medium",
    whiteSpace: "nowrap",
  },
  variants: {
    unset: { true: { color: "text.muted", fontWeight: "normal" } },
    /** The method can be a long phrase, so it alone may wrap. */
    wrap: { true: { whiteSpace: "normal" } },
  },
});

/** The saved salary and contributions, under the pots. */
export const factsBlock = cva({
  base: { display: "flex", flexDirection: "column", gap: "1", minWidth: 0, mt: "2" },
});

/** Their heading, with the one "Edit" for them at its end. */
export const factsHeader = cva({
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "3" },
});

export const factsTitle = cva({
  base: { margin: 0, textStyle: "heading.sm", color: "text.primary" },
});
