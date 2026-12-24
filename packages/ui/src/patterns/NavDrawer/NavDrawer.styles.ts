import { cva } from "../../../styled-system/css";
import {
  modalEnterTiming,
  modalExitTiming,
  modalOverlayMotion,
} from "../../primitives/Dialog/modalMotion";

/**
 * The Radix overlay that holds the backdrop and the panel. It lays nothing out itself; it is the
 * scroll-lock root, so the page behind cannot scroll while the panel inside still can.
 */
export const navDrawerLayer = cva({
  base: { display: "contents" },
});

export const navDrawerBackdrop = cva({
  base: {
    position: "fixed",
    inset: 0,
    backgroundColor: "surface.scrim",
    zIndex: 90,
    _motionSafe: modalOverlayMotion,
    // The page takes presses again from the moment the drawer starts to close.
    _closed: { pointerEvents: "none" },
  },
});

export const navDrawerPanel = cva({
  base: {
    position: "fixed",
    top: 0,
    bottom: 0,
    height: "100vh",
    maxHeight: "100dvh",
    width: "85%",
    maxWidth: "320px",
    backgroundColor: "surface.card",
    zIndex: 100,
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    padding: "20px 16px",
    // Clear the notch and the home indicator on a phone held sideways (phone audit P15).
    paddingTop: "max(20px, env(safe-area-inset-top))",
    paddingBottom: "max(20px, env(safe-area-inset-bottom))",
    overscrollBehavior: "contain",
    boxShadow: "overlay",
    overflowY: "auto",
    // Solid from its edge and back, with a sheet's timing (Sheet).
    _motionSafe: { ...modalEnterTiming, _closed: modalExitTiming },
  },
  variants: {
    side: {
      left: {
        left: 0,
        borderRightWidth: "1px",
        borderRightStyle: "solid",
        borderRightColor: "border.subtle",
        paddingLeft: "max(16px, env(safe-area-inset-left))",
        _motionSafe: {
          animationName: "sheetInLeft",
          _closed: { animationName: "sheetOutLeft" },
        },
      },
      right: {
        right: 0,
        borderLeftWidth: "1px",
        borderLeftStyle: "solid",
        borderLeftColor: "border.subtle",
        paddingRight: "max(16px, env(safe-area-inset-right))",
        _motionSafe: {
          animationName: "sheetInRight",
          _closed: { animationName: "sheetOutRight" },
        },
      },
    },
  },
  defaultVariants: { side: "right" },
});

export const navDrawerHeader = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: "4",
    marginBottom: "4",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
  },
});

const navDrawerInteractive = {
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border.subtle",
  backgroundColor: "surface.canvas",
  color: "text.primary",
  _motionSafe: {
    transitionProperty: "border-color, color",
    transitionDuration: "fast",
    transitionTimingFunction: "standard",
  },
  _hover: { borderColor: "primary.border", color: "primary" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
} as const;

export const navDrawerClose = cva({
  base: {
    ...navDrawerInteractive,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: "44px",
    height: "44px",
    borderRadius: "lg",
    cursor: "pointer",
  },
});

export const navDrawerBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "1" },
});

export const navDrawerFooter = cva({
  base: {
    marginTop: "6",
    paddingTop: "4",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    display: "flex",
    flexDirection: "column",
    gap: "3",
  },
});

/** A full-width link row inside the drawer (44px tall). */
export const navDrawerLink = cva({
  base: {
    ...navDrawerInteractive,
    display: "flex",
    alignItems: "center",
    gap: "3",
    minHeight: "44px",
    padding: "12px 16px",
    borderRadius: "lg",
    textDecoration: "none",
    textStyle: "label.md",
  },
});
