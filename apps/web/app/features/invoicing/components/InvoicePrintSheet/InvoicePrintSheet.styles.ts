import { cva } from "@repo/ui/styled-system/css";

/**
 * The printed invoice (layout A, "Classic"): black ink on white paper in both themes, from the
 * `material.document` tokens, so the preview shows the page as it prints. The page itself is
 * `data-print-root`: `index.css` prints it alone, on an A4 page with no browser margins, and the
 * padding here is the page's margin (repeated on each page by `boxDecorationBreak`).
 */
export const sheet = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6",
    p: { base: "5", md: "8" },
    bg: "material.document.paper",
    color: "material.document.ink",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "material.document.rule",
    borderRadius: "md",
    textStyle: "body.sm",
    fontVariantNumeric: "tabular-nums",
    printColorAdjust: "exact",
    _print: {
      p: "14mm 16mm",
      borderWidth: "0",
      borderRadius: "0",
      boxDecorationBreak: "clone",
    },
  },
});

/** Business details on the left, "Invoice" and its number on the right. */
export const header = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "4",
    pb: "5",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "material.document.ruleStrong",
  },
});

export const stack = cva({
  base: { display: "flex", flexDirection: "column", gap: "0.5", minWidth: "0" },
});

export const titleBlock = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "1" },
});

export const businessName = cva({
  base: { textStyle: "heading.sm", color: "material.document.ink", margin: "0" },
});

export const invoiceHeading = cva({
  base: { textStyle: "heading.lg", color: "material.document.ink", margin: "0" },
});

export const invoiceNumber = cva({
  base: { textStyle: "label.md", fontWeight: "semibold", color: "material.document.ink" },
});

export const muted = cva({
  base: { color: "material.document.inkMuted", whiteSpace: "pre-line" },
});

export const label = cva({
  base: { textStyle: "label.sm", color: "material.document.inkMuted" },
});

export const clientName = cva({
  base: { textStyle: "label.md", fontWeight: "semibold", color: "material.document.ink" },
});

/** The client on the left, the dates, rate and amount due on the right. */
export const details = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
    gap: "5",
  },
});

export const facts = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "3 4",
    alignContent: "start",
    margin: "0",
  },
});

export const factValue = cva({
  base: { margin: "0", fontWeight: "semibold", fontVariantNumeric: "tabular-nums" },
});

export const table = cva({
  base: { width: "100%", borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" },
});

export const headCell = cva({
  base: {
    textStyle: "label.sm",
    color: "material.document.inkMuted",
    textAlign: "left",
    pb: "2",
    pr: "3",
    borderBottomWidth: "1.5px",
    borderBottomStyle: "solid",
    borderBottomColor: "material.document.ruleStrong",
    _last: { pr: "0" },
  },
  variants: { numeric: { true: { textAlign: "right" } } },
});

export const cell = cva({
  base: {
    py: "2",
    pr: "3",
    verticalAlign: "top",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "material.document.rule",
    _last: { pr: "0" },
  },
  variants: {
    numeric: { true: { textAlign: "right", whiteSpace: "nowrap" } },
    nowrap: { true: { whiteSpace: "nowrap" } },
    quiet: { true: { color: "material.document.inkMuted" } },
  },
});

/** Rows stay whole across a page break. */
export const row = cva({
  base: { breakInside: "avoid" },
});

/** A line's extra detail: small grey text under its description. */
export const lineDetail = cva({
  base: { textStyle: "label.sm", fontWeight: "regular", color: "material.document.inkMuted" },
});

export const totals = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1.5",
    alignSelf: "flex-end",
    width: "100%",
    maxWidth: "72",
    breakInside: "avoid",
  },
});

export const totalRow = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    gap: "4",
    color: "material.document.inkMuted",
    fontVariantNumeric: "tabular-nums",
  },
  variants: {
    grand: {
      true: {
        textStyle: "body.md",
        fontWeight: "bold",
        color: "material.document.ink",
        pt: "1.5",
        borderTopWidth: "1px",
        borderTopStyle: "solid",
        borderTopColor: "material.document.ruleStrong",
      },
    },
  },
});

export const payment = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    pt: "4",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "material.document.rule",
    breakInside: "avoid",
  },
});
