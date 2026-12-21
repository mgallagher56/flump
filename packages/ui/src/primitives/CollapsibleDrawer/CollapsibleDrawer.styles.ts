import { cva } from "../../../styled-system/css";

export const drawerContainer = cva({
  base: {
    borderRadius: "2xl",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "surface.card",
    overflow: "hidden",
  },
});

export const drawerHeaderButton = cva({
  base: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "4",
    p: { base: "14px 16px", md: "16px 20px" },
    minHeight: "touch",
    backgroundColor: "transparent",
    border: "none",
    cursor: "pointer",
    textAlign: "left",
    color: "text.primary",
    _motionSafe: { transition: "background-color token(durations.fast) token(easings.standard)" },
    _hover: {
      backgroundColor: "surface.subtle",
    },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "-2px",
    },
  },
});

export const drawerTitleRow = cva({
  base: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "2" },
});

export const drawerTitle = cva({
  base: { textStyle: "label.md", fontWeight: "semibold", color: "text.primary" },
});

export const drawerSubtitle = cva({
  base: {
    textStyle: "body.sm",
    color: "text.muted",
    mt: "0.5",
    mb: "0",
    fontVariantNumeric: "tabular-nums",
  },
});

export const drawerCount = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
  },
});

// B14: a drawer trigger is a small outline pill with a chevron (32px high, border.strong, radius
// lg). The card variant's trailing action and the quiet variant's button share this look.
const pillLook = {
  display: "inline-flex",
  alignItems: "center",
  gap: "1.5",
  height: "control.sm",
  px: "3",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border.strong",
  borderRadius: "lg",
  textStyle: "label.sm",
  fontWeight: "semibold",
  color: "text.primary",
  whiteSpace: "nowrap",
} as const;

export const drawerAction = cva({
  base: {
    ...pillLook,
    flexShrink: 0,
    // The whole header row is the button (its 44px target and hover); the pill is its visual cue.
    backgroundColor: "surface.card",
  },
});

export const drawerChevron = cva({
  base: {
    display: "inline-flex",
    flexShrink: 0,
    _motionSafe: { transition: "transform token(durations.base) token(easings.standard)" },
  },
  variants: {
    open: { true: { transform: "rotate(180deg)" }, false: {} },
  },
  defaultVariants: { open: false },
});

export const drawerBody = cva({
  base: {
    p: { base: "16px", md: "20px" },
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    backgroundColor: "surface.card",
    overflowX: "auto",
    fontVariantNumeric: "tabular-nums",
    _motionSafe: {
      animationName: "fadeIn",
      animationDuration: "base",
      animationTimingFunction: "enter",
    },
  },
});

// Quiet variant: a text button with no card chrome (plan P10.5, "Show data", "Show details").
export const drawerQuietContainer = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", width: "100%" },
});

export const drawerQuietButton = cva({
  base: {
    ...pillLook,
    // A long title ("Rental property records for 2026/27 3 records") wraps inside its container
    // on a phone instead of running past it. One line stays the 32px pill: minHeight sets it, and
    // the 2px padding (24px line + border + padding = 30px) stays under it.
    height: "auto",
    minHeight: "control.sm",
    maxWidth: "100%",
    py: "0.5",
    whiteSpace: "normal",
    textAlign: "start",
    position: "relative",
    backgroundColor: "transparent",
    cursor: "pointer",
    textDecoration: "none",
    // Keeps the 32px look but gives coarse pointers a 44px target with an invisible hit area.
    "@media (pointer: coarse)": {
      _before: {
        content: '""',
        position: "absolute",
        insetInline: "0",
        top: "50%",
        transform: "translateY(-50%)",
        height: "touch",
      },
    },
    _hover: { backgroundColor: "surface.subtle" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});

// 20px under the trigger (a card section gap), so what opens reads as its own block
// rather than sitting on the pill (owner, 10 December 2026: "Hide details" touched its table).
export const drawerQuietBody = cva({
  base: {
    width: "100%",
    pt: "5",
    overflowX: "auto",
    fontVariantNumeric: "tabular-nums",
    _motionSafe: {
      animationName: "fadeIn",
      animationDuration: "base",
      animationTimingFunction: "enter",
    },
  },
});
