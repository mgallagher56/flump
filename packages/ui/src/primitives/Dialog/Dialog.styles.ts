import { cva } from "../../../styled-system/css";

/**
 * One timing for every modal (Dialog, Sheet, ConfirmDialog), applied under `_motionSafe` so
 * reduced motion shows and hides them at once. The scrim and the panel enter together over `slow`
 * and leave together over `base`. Each exit keyframe differs from its enter one, so Radix's
 * Presence keeps the closing modal mounted until it ends (owner A4, 20 December 2026: the scrim
 * had no animation and nothing animated on close, so a modal popped in and vanished).
 */
export const modalEnterTiming = {
  animationDuration: "slow",
  animationTimingFunction: "enter",
} as const;

export const modalExitTiming = {
  animationDuration: "base",
  animationTimingFunction: "exit",
  // Holds the last frame until Radix unmounts, so the panel never flashes back at the end.
  animationFillMode: "forwards",
} as const;

/** The scrim behind any modal: fades in on open and out on close. */
export const modalOverlayMotion = {
  ...modalEnterTiming,
  animationName: "fadeIn",
  _closed: { ...modalExitTiming, animationName: "fadeOut" },
} as const;

export const dialogOverlayRecipe = cva({
  base: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    // Ends at the top of the on-screen keyboard (useVisualViewportInset), so the bottom-anchored
    // dialog sits above it and the page behind never has to pan to show a field.
    bottom: "var(--keyboard-inset, 0px)",
    backgroundColor: "surface.scrim",
    // Above MobileBottomBar (80), the nav drawer (90/100) and every token layer, so a dialog is never covered.
    zIndex: 200,
    display: "flex",
    // One rule with Sheet (STYLE-GUIDE "Dialog or sheet"): under md every modal rises from the
    // bottom of the screen; from md a dialog is centred.
    alignItems: { base: "flex-end", md: "center" },
    justifyContent: "center",
    padding: { base: "0", md: "4" },
    _motionSafe: modalOverlayMotion,
  },
});

export const dialogContentRecipe = cva({
  base: {
    backgroundColor: "surface.overlay",
    color: "text.primary",
    borderRadius: { base: "0", md: "tray" },
    borderTopLeftRadius: "tray",
    borderTopRightRadius: "tray",
    border: "1px solid",
    borderColor: "border.subtle",
    borderBottomWidth: { base: "0", md: "1px" },
    boxShadow: "overlay",
    width: "100%",
    // Dynamic viewport units: on a phone `vh` counts the area under the browser's toolbars, so a
    // tall dialog's last field and actions sat behind the toolbar and the bottom bar (R2-8).
    // With the keyboard open, no taller than what can be seen above it.
    maxHeight: {
      base: "min(94dvh, calc(var(--visual-viewport-height, 100dvh) * 0.94))",
      md: "min(85dvh, calc(var(--visual-viewport-height, 100dvh) * 0.85))",
    },
    overflowY: "auto",
    padding: { base: "5", md: "7" },
    // Phone: clear of the home indicator, like a bottom sheet.
    paddingBottom: { base: "calc({spacing.5} + env(safe-area-inset-bottom, 0px))", md: "7" },
    display: "flex",
    flexDirection: "column",
    gap: "5",
    outline: "none",
    _motionSafe: {
      ...modalEnterTiming,
      // Rises from the bottom on a phone, scales in when centred. Split by `mdDown` and `md` so
      // the two never overlap: with `base` and `md`, Panda wrote the plain rule after the `md` one
      // and the centred dialog slid up too.
      animationName: { mdDown: "slideUp", md: "scaleIn" },
      _closed: {
        ...modalExitTiming,
        animationName: { mdDown: "slideOutDown", md: "scaleOut" },
      },
    },
  },
  variants: {
    size: {
      // Full width as a phone bottom sheet; the size applies from md.
      sm: { maxWidth: { base: "100%", md: "400px" } },
      md: { maxWidth: { base: "100%", md: "480px" } },
      lg: { maxWidth: { base: "100%", md: "640px" } },
    },
  },
  defaultVariants: { size: "md" },
});

export const dialogHeaderRecipe = cva({
  base: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "3",
  },
});

export const dialogTitleRecipe = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: 0 },
});

export const dialogDescriptionRecipe = cva({
  base: { textStyle: "body.sm", color: "text.muted", marginTop: "1", marginBottom: 0 },
});

/** Space above the footer's action row; the row itself is `FormActions`. */
export const dialogFooterRecipe = cva({
  base: { marginTop: "2" },
});

export const dialogCloseRecipe = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: "44px",
    minHeight: "44px",
    margin: "-2.5",
    background: "none",
    border: "none",
    color: "text.muted",
    cursor: "pointer",
    borderRadius: "md",
    flexShrink: 0,
    // The whole 44px target shows on hover, so the close control reads at its real size.
    _hover: { color: "text.primary", backgroundColor: "surface.subtle" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});
