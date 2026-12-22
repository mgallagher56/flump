import { cva } from "@repo/ui/styled-system/css";

/** A cost's name: the button that opens it, stretched over its row. */
export const rowButton = cva({
  base: {
    textStyle: "label.md",
    color: "text.primary",
    background: "transparent",
    border: "none",
    padding: 0,
    textAlign: "start",
    cursor: "pointer",
    overflowWrap: "anywhere",
    _hover: { color: "primary" },
    _focusVisible: { color: "primary" },
  },
});

/** A figure with its button at the end of the row. */
export const rowEnd = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: "3",
    fontVariantNumeric: "tabular-nums",
  },
});

export const headerActions = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "2" },
});
