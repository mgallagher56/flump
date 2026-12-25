import { cva } from "@repo/ui/styled-system/css";

/**
 * Room in the heading for the stamp at its start and the options button at its end. Beside a taller
 * card the drawing sits in the middle of the space, with its data row at the foot.
 */
export const figureRoot = cva({
  base: {
    flex: "1 1 auto",
    "& > [aria-hidden]": { marginBlock: "auto" },
    "& figcaption": {
      minHeight: "40px",
      paddingInlineStart: "52px",
      fontVariantNumeric: "tabular-nums",
    },
  },
  variants: {
    options: {
      true: { "& figcaption": { paddingInlineEnd: "44px" } },
      false: {},
    },
  },
});

export const figureStack = cva({
  base: { display: "flex", flex: "1 1 auto", flexDirection: "column", gap: "3", minWidth: 0 },
});

export const figureEmpty = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    minHeight: "40px",
    paddingInlineStart: "52px",
    fontVariantNumeric: "tabular-nums",
  },
  variants: {
    options: { true: { paddingInlineEnd: "44px" }, false: {} },
  },
});

export const figureEmptyText = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

/** A table shown in place of the drawing scrolls inside its card. */
export const figureTable = cva({ base: { minWidth: 0, overflowX: "auto" } });
