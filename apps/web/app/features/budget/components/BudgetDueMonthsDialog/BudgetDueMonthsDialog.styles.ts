import { cva, sva } from "@repo/ui/styled-system/css";

export const dueMonthsForm = sva({
  slots: ["root", "months", "legend", "hint", "grid"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "5" },
    months: { border: "none", m: "0", p: "0", minWidth: "0" },
    legend: { textStyle: "label.md", color: "text.primary", p: "0" },
    hint: { m: "0", mt: "1", mb: "3", textStyle: "body.sm", color: "text.secondary" },
    grid: {
      display: "grid",
      gridTemplateColumns: { base: "repeat(3, minmax(0, 1fr))", sm: "repeat(4, minmax(0, 1fr))" },
      gap: "2",
    },
  },
});

export const monthButton = cva({
  base: {
    minH: "touch",
    px: "1",
    borderRadius: "control",
    borderWidth: "1px",
    borderStyle: "solid",
    textStyle: "label.sm",
    cursor: "pointer",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
  variants: {
    picked: {
      true: {
        bg: "primary.solid",
        borderColor: "primary.solid",
        color: "primary.foreground",
        _hover: { bg: "primary.hover" },
      },
      false: {
        bg: "surface.card",
        borderColor: "border.input",
        color: "text.primary",
        _hover: { bg: "surface.subtle" },
      },
    },
  },
});
