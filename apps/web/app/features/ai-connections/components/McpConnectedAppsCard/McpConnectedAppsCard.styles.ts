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
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    minWidth: 0,
  },
});

export const appRow = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column", md: "row" },
    flexWrap: { md: "wrap" },
    alignItems: { base: "flex-start", md: "center" },
    gap: { base: "2", md: "4" },
    paddingBlock: "3",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    minWidth: 0,
    textStyle: "body.sm",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

/** One piece of an app row; the name takes the spare width from `md`. */
export const appCell = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2", minWidth: 0 },
  variants: {
    part: {
      name: { md: { flex: "1 1 0" } },
      usage: {
        flexDirection: "column",
        alignItems: "flex-start",
        gap: "0",
        color: "text.muted",
        md: { flexShrink: 0 },
      },
      action: { md: { marginLeft: "auto", flexShrink: 0 } },
    },
  },
});

export const appLabel = cva({
  base: { textStyle: "label.md", color: "text.primary", overflowWrap: "anywhere" },
});

/** The proposals switch takes a line of its own under the row's facts. */
export const appSwitch = cva({
  base: { flexBasis: "100%", minWidth: 0 },
});
