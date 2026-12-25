import { cva } from "@repo/ui/styled-system/css";

/** Across the foot of the window, above the phone's bottom bar. Presses beside it reach the page. */
export const switchLayer = cva({
  base: {
    position: "fixed",
    insetInline: "0",
    bottom:
      "calc(var(--app-bottom-bar-offset, 0px) + env(safe-area-inset-bottom, 0px) + token(spacing.3))",
    zIndex: "header",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "2",
    px: "3",
    py: "0",
    margin: "0",
    borderWidth: "0",
    minWidth: "0",
    pointerEvents: "none",
    "& > *": { pointerEvents: "auto" },
  },
});

export const switchTrack = cva({
  base: {
    display: "flex",
    // Enlarged text on a phone: one example under the other, none off the edge.
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "1",
    padding: "1",
    maxWidth: "100%",
    borderRadius: "card",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "surface.card",
    boxShadow: "floating",
  },
});

export const switchDetails = cva({
  base: { width: "100%", maxWidth: "360px", maxHeight: "60dvh", overflowY: "auto" },
});

export const switchHeading = cva({
  base: { display: "flex", alignItems: "center", gap: "3" },
});
