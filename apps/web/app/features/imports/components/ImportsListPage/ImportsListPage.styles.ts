import { cva } from "@repo/ui/styled-system/css";

export const tableCard = cva({
  base: { minWidth: 0, fontVariantNumeric: "tabular-nums" },
});

/** The row its link stretches over. */
export const row = cva({ base: { position: "relative" } });

export const titleCell = cva({
  base: { textAlign: "start", width: { md: "55%" } },
});

/** Covers its whole row, so a press anywhere on the row opens the import. */
export const openLink = cva({
  base: {
    color: "text.primary",
    fontWeight: "semibold",
    // The stacked table keeps its cells to one line on a wide screen; a long name wraps.
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    _hover: { textDecoration: "underline" },
    "&::after": { content: '""', position: "absolute", inset: 0 },
    _focusVisible: {
      outline: "none",
      "&::after": {
        outlineWidth: "2px",
        outlineStyle: "solid",
        outlineColor: "border.focusRing",
        outlineOffset: "-4px",
      },
    },
  },
});

/** Above the row's link, so its button can be pressed. */
export const actionCell = cva({ base: { position: "relative", zIndex: 1 } });
