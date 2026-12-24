import { cva } from "@repo/ui/styled-system/css";

export const questionsHint = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "3",
    padding: "4",
    minHeight: "touch",
    borderRadius: "panel",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "surface.tint.teal",
    backgroundImage: "var(--grain-standard, none)",
    color: "text.primary",
    textDecoration: "none",
    _hover: { borderColor: "primary.emphasis" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    _highContrast: { backgroundImage: "none" },
  },
});

export const arrow = cva({ base: { display: "inline-flex", color: "primary" } });
