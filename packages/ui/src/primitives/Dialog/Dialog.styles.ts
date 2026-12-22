import { cva } from "../../../styled-system/css";
import { modalEnterTiming, modalExitTiming, modalOverlayMotion } from "./modalMotion";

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
    // A field reached with Tab stops clear of the header held at the top.
    scrollPaddingTop: "20",
    padding: { base: "5", md: "7" },
    // The header holds the space above itself: browsers measure a sticky header from inside the
    // scroller's own padding, so padding here pushed it down over the words under it.
    paddingTop: { base: "0", md: "0" },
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

/**
 * The title and the close button stay in view while the rest scrolls under them (design review,
 * 22 Dec 2026: a long dialog scrolled both away). It holds the dialog's space above the title and
 * covers the space at its sides, so nothing shows above or beside it. The strip under the title is
 * no taller than the gap to the description, which it would otherwise cover.
 */
export const dialogHeaderRecipe = cva({
  base: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "4",
    position: "sticky",
    top: "0",
    zIndex: 1,
    backgroundColor: "surface.overlay",
    marginInline: { base: "-5", md: "-7" },
    marginBottom: "-1",
    paddingTop: { base: "5", md: "7" },
    paddingInline: { base: "5", md: "7" },
    paddingBottom: "1",
    // The on-screen keyboard is open: the fields get the little height there is.
    "html[data-keyboard-open] &": { position: "static" },
  },
});

export const dialogTitleRecipe = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: 0 },
});

export const dialogDescriptionRecipe = cva({
  base: {
    textStyle: "body.sm",
    color: "text.muted",
    // 4px under the title: the header's own 20px gap, taken back.
    marginTop: "-4",
    marginBottom: 0,
    // As wide as the title. It sits outside the header's row, so it scrolls away under the title,
    // and has to keep the close button's column clear itself: the button's 24px in the row (44px
    // less its margins) and the row's 16px gap. The focus ring reaches 38px in.
    paddingInlineEnd: "10",
  },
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
