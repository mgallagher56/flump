import { cva } from "@repo/ui/styled-system/css";

export const container = cva({
  base: { position: "relative", display: "inline-flex", alignItems: "center" },
  variants: {
    // Bridges the gap down to the open menu, so a slow pointer crossing it stays on the avatar.
    open: {
      true: {
        _after: {
          content: '""',
          position: "absolute",
          top: "100%",
          insetInline: "0",
          height: "2",
        },
      },
    },
  },
});

const control = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: "44px",
  borderRadius: "full",
  color: "text.secondary",
  _focusVisible: {
    outline: "2px solid",
    outlineColor: "border.focusRing",
    outlineOffset: "2px",
  },
} as const;

/**
 * The avatar: a link to Profile. On a touch screen it reaches over the arrow too, since a first tap
 * on either opens the menu: one target wider than 44px, not two narrow ones side by side.
 */
export const avatarLink = cva({
  base: {
    ...control,
    padding: "1",
    "@media (pointer: coarse)": {
      _after: { content: '""', position: "absolute", inset: "0" },
    },
  },
});

/** The arrow beside it, which opens the menu. */
export const trigger = cva({
  base: {
    ...control,
    minWidth: "6",
    marginLeft: "-1",
    padding: "0",
    borderWidth: "0",
    backgroundColor: "transparent",
    cursor: "pointer",
    _hover: { color: "text.primary" },
  },
});

export const panel = cva({
  base: {
    position: "absolute",
    top: "100%",
    right: "0",
    mt: "2",
    minWidth: "220px",
    padding: "2",
    borderRadius: "xl",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    backgroundColor: "surface.overlay",
    boxShadow: "overlay",
    zIndex: 100,
    display: "flex",
    flexDirection: "column",
    gap: "1",
  },
});

export const item = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "3",
    width: "100%",
    padding: "10px 12px",
    // 44px on touch screens (phone audit P45).
    "@media (pointer: coarse)": { minHeight: "touch" },
    borderRadius: "lg",
    borderWidth: "0",
    textAlign: "left",
    textDecoration: "none",
    textStyle: "label.md",
    color: "text.primary",
    backgroundColor: "transparent",
    cursor: "pointer",
    _hover: { backgroundColor: "surface.subtle" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "-2px",
    },
  },
});

export const divider = cva({
  base: { height: "1px", margin: "1 0", backgroundColor: "border.subtle" },
});

export const srOnly = cva({ base: { srOnly: true } });
