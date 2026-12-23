import { sva } from "@repo/ui/styled-system/css";

/** Set-up's question: one row for each answer, two side by side from md (mock-ups, 22 Dec 2026). */
export const setupQuestionRecipe = sva({
  slots: ["root", "pick", "input", "label", "box"],
  base: {
    root: {
      display: "grid",
      gap: "2.5",
      gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
      minWidth: 0,
      margin: 0,
      padding: 0,
      border: "none",
    },
    pick: {
      position: "relative",
      display: "flex",
      alignItems: "center",
      gap: "3",
      minHeight: "3.5rem",
      paddingBlock: "2",
      paddingInline: "3",
      borderRadius: "xl",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.subtle",
      backgroundColor: "surface.card",
      cursor: "pointer",
      "&:has(:checked)": {
        borderColor: "text.primary",
        boxShadow: "inset 0 0 0 1px token(colors.text.primary)",
      },
      "&:has(:focus-visible)": {
        outlineWidth: "2px",
        outlineStyle: "solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
      },
      "&:has(:disabled)": { cursor: "default" },
    },
    // The whole row is the checkbox: the native one is laid over it, unseen.
    input: {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      margin: 0,
      opacity: 0,
      cursor: "inherit",
    },
    label: { flex: "1 1 auto", minWidth: 0, textStyle: "label.md", color: "text.primary" },
    box: {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "6",
      height: "6",
      borderRadius: "md",
      borderWidth: "1.5px",
      borderStyle: "solid",
      borderColor: "border.strong",
      color: "surface.card",
      // Hidden, not transparent: forced colours would draw a transparent tick.
      "& > *": { visibility: "hidden" },
      ":checked ~ &": {
        backgroundColor: "text.primary",
        borderColor: "text.primary",
        "& > *": { visibility: "visible" },
      },
    },
  },
});
