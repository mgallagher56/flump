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

/** The line under a cost's name, which can hold a date and amounts. */
export const rowLine = cva({ base: { fontVariantNumeric: "tabular-nums" } });
