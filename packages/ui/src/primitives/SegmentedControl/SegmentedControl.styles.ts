import { sva } from "../../../styled-system/css";

/**
 * A pick of one from two to four short options, drawn as one track with the chosen segment raised.
 * It reads as a single setting, not as a row of separate actions (text-controls audit, 10 Dec 2026).
 */
export const segmentedControlRecipe = sva({
  slots: ["root", "legend", "track", "segment", "input", "label"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "1.5",
      minWidth: 0,
      margin: 0,
      padding: 0,
      borderWidth: 0,
    },
    legend: {
      textStyle: "label.md",
      fontWeight: "semibold",
      color: "text.primary",
      padding: 0,
      mb: "1.5",
    },
    track: {
      display: "inline-flex",
      // The marker (a segment's `::before`) stacks inside the track: over its fill, under every label.
      isolation: "isolate",
      flexWrap: "wrap",
      alignSelf: "flex-start",
      maxWidth: "100%",
      gap: "2px",
      padding: "2px",
      borderRadius: "xl",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.strong",
      backgroundColor: "surface.sunken",
    },
    segment: {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      flex: "1 1 auto",
      minHeight: "density.control.md",
      paddingInline: "4",
      borderRadius: "lg",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "transparent",
      color: "text.secondary",
      cursor: "pointer",
      textAlign: "center",
      "@media (pointer: coarse)": { minHeight: "touch" },
      _motionSafe: {
        transitionProperty: "background-color, color",
        transitionDuration: "fast",
        transitionTimingFunction: "standard",
      },
      "@media (hover: hover)": {
        _hover: { color: "text.primary", backgroundColor: "surface.hover" },
      },
      // The chosen segment is raised (card fill, an edge and a shadow), so it does not rest on
      // colour alone. The weight stays the same, so choosing never shifts the neighbours.
      // The raise is its own layer behind the label, so it can slide from segment to segment
      // (`useSlidingMarker`).
      "&:has(input:checked)": {
        color: "primary",
        "&, &:hover": { backgroundColor: "transparent" },
      },
      _before: {
        position: "absolute",
        // Over the segment's own clear border.
        inset: "-1px",
        zIndex: "-1",
        borderRadius: "inherit",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "primary",
        backgroundColor: "surface.card",
        boxShadow: "xs",
      },
      // Only the chosen one has a layer to draw.
      "&:has(input:checked)::before": { content: '""' },
      "&:has(input:focus-visible)": {
        outlineWidth: "2px",
        outlineStyle: "solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
      },
      "&[data-disabled=true]": { color: "text.muted", cursor: "not-allowed" },
    },
    input: {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      margin: 0,
      opacity: 0,
      cursor: "inherit",
    },
    label: { textStyle: "label.md", fontWeight: "semibold" },
  },
});
