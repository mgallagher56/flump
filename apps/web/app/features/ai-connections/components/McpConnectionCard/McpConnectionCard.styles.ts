import { cva } from "@repo/ui/styled-system/css";

/**
 * The card sits in the Connect AI tab, so its sections use `PageSection` headers and the shared
 * settings styles (`sectionCard`, `sectionLead`, `statusText`). These recipes cover only what
 * those do not: the token rows and the link up the page.
 */

export const actionRow = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "3" },
});

export const setupLink = cva({
  base: {
    color: "primary",
    fontWeight: "semibold",
    textDecoration: "underline",
    textUnderlineOffset: "2px",
    alignSelf: "flex-start",
  },
});

/** The tokens, one row each. Rows stack on phones and never scroll sideways. */
export const tokenList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    margin: 0,
    padding: 0,
    listStyleType: "none",
    minWidth: 0,
  },
});

export const tokenRow = cva({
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
 * What a token row says: name and state on one line, the rest on the next. It takes the row's spare
 * width as one block, so no piece of it squeezes the name.
 */
export const tokenDetails = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1.5",
    minWidth: 0,
    md: { flex: "1 1 0" },
  },
});

/** One line of a token row, or its action. */
export const tokenCell = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2", minWidth: 0 },
  variants: {
    part: {
      details: { columnGap: "3" },
      usage: { color: "text.muted", columnGap: "3" },
      action: { md: { flexShrink: 0 } },
    },
  },
});

export const tokenLabel = cva({
  base: { textStyle: "label.md", color: "text.primary", overflowWrap: "anywhere" },
});

export const tokenPrefix = cva({
  base: {
    fontFamily: "mono",
    textStyle: "body.sm",
    fontVariantNumeric: "tabular-nums",
    overflowWrap: "anywhere",
  },
});
