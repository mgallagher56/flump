import { cva } from "../../../styled-system/css";
import { modalEnterTiming, modalExitTiming, modalOverlayMotion } from "./modalMotion";

/**
 * Wider than a laptop (1800px): the `screen` size stops filling the window here and is a large
 * window of its own (owner, 23 December 2026).
 */
const VERY_LARGE_SCREEN = "_veryWide";

/** The widest a `screen` dialog's content runs. */
const SCREEN_CONTENT = "1056px";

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
  variants: { size: { screen: { padding: { md: "0" }, [VERY_LARGE_SCREEN]: { padding: "8" } } } },
});

/**
 * The bar the actions sit on. The negative inset and the matching padding cover the dialog's own
 * bottom padding, so the fields scroll under the bar rather than show through the gap. It lets go
 * where there is little height to give: with the on-screen keyboard open, or on a short screen.
 */
const DIALOG_ACTIONS_BAR = {
  position: "sticky",
  bottom: { base: "calc(-1 * ({spacing.5} + env(safe-area-inset-bottom, 0px)))", md: "-7" },
  zIndex: 1,
  marginTop: "0",
  marginInline: { base: "-5", md: "-7" },
  marginBottom: { base: "calc(-1 * ({spacing.5} + env(safe-area-inset-bottom, 0px)))", md: "-7" },
  paddingTop: "4",
  paddingInline: { base: "5", md: "7" },
  paddingBottom: { base: "calc({spacing.5} + env(safe-area-inset-bottom, 0px))", md: "7" },
  backgroundColor: "surface.overlay",
  borderTopWidth: "1px",
  borderTopStyle: "solid",
  borderTopColor: "border.subtle",
  "html[data-keyboard-open] &": { position: "static" },
  "@media (max-height: 479.98px)": { position: "static" },
} as const;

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
    // A field reached with Tab stops clear of the header held at the top and the actions held at
    // the bottom.
    scrollPaddingTop: "20",
    scrollPaddingBottom: "48",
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
    // The action row stays in view while the fields scroll under it, whether it is the dialog's own
    // `footer` or a `FormActions` that ends the form inside (one style of pop-up, 22 Dec 2026).
    "& [data-form-actions]": DIALOG_ACTIONS_BAR,
    // On a phone Cancel and the main button share a row, so the held bar takes less of the screen;
    // words too long for that put the main button on top, as a stack does.
    "& [data-form-actions-main]": {
      flexDirection: "row",
      flexWrap: { base: "wrap-reverse", sm: "wrap" },
    },
    "& [data-form-actions-main] > *": { width: "auto", flexGrow: { base: 1, sm: 0 } },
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
      xl: { maxWidth: { base: "100%", md: "960px" } },
      // The whole screen, for a choice from everything there is.
      screen: {
        maxWidth: "100%",
        height: "100dvh",
        maxHeight: { base: "100dvh", md: "100dvh" },
        // Pictures behind the content may run past the edges; it only ever scrolls down.
        overflowX: "hidden",
        // The page's own ground, so cards stand out on it as they do on a page.
        backgroundColor: "surface.canvas",
        // On a phone it comes in from the side its menu button is on, as the tablets' menu sits.
        _motionSafe: {
          animationName: { mdDown: "sheetInLeft", md: "scaleIn" },
          _closed: { animationName: { mdDown: "sheetOutLeft", md: "scaleOut" } },
        },
        // Doubled, to win over the app's own dialog corners (app-look.css).
        "&&": { borderRadius: "0", borderWidth: "0" },
        [VERY_LARGE_SCREEN]: {
          maxWidth: "1120px",
          height: "auto",
          maxHeight: "85dvh",
          "&&": { borderRadius: "tray", borderWidth: "1px" },
        },
      },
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
  variants: {
    size: {
      // The title and the close button line up with the content, which is centred on a wide screen.
      screen: {
        backgroundColor: "surface.canvas",
        // On a phone the close button is where the menu button that opened it was.
        flexDirection: { base: "row-reverse", md: "row" },
        justifyContent: { base: "flex-end", md: "space-between" },
        paddingInline: { md: `calc({spacing.7} + max(0px, (100% - ${SCREEN_CONTENT}) / 2))` },
      },
    },
  },
});

export const dialogTitleRecipe = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: 0 },
  variants: {
    size: {
      // A page's worth of content, so a page-sized name where there is room for one.
      screen: { textStyle: { base: "heading.md", md: "heading.xl" } },
    },
  },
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
