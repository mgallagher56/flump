import { cva } from "@repo/ui/styled-system/css";

/**
 * Connected apps sits in the Connect AI tab beside the tokens, so its rows match the token rows
 * (McpConnectionCard.styles): one row per app, stacked on phones, never scrolling sideways.
 */

export const appList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    margin: 0,
    padding: 0,
    listStyleType: "none",
    minWidth: 0,
  },
});

export const appRow = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column", md: "row" },
    alignItems: { base: "flex-start", md: "center" },
    gap: { base: "2", md: "4" },
    paddingBlock: "3",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _first: { paddingTop: "0" },
    _last: { paddingBottom: "0", borderBottomWidth: "0" },
    minWidth: 0,
    textStyle: "body.sm",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

/**
 * What an app row says: name and state on one line, the dates below. It takes the row's spare width
 * as one block, so the buttons never squeeze the name.
 */
export const appDetails = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1.5",
    minWidth: 0,
    md: { flex: "1 1 0" },
  },
});

/** One line of an app row, or its actions. */
export const appCell = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2", minWidth: 0 },
  variants: {
    part: {
      usage: {
        flexDirection: "column",
        alignItems: "flex-start",
        gap: "0",
        color: "text.muted",
      },
      action: { md: { flexShrink: 0 } },
    },
  },
});

export const appLabel = cva({
  base: { textStyle: "label.md", color: "text.primary", overflowWrap: "anywhere" },
});
