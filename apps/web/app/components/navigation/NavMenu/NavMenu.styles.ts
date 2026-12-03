import { cva } from "@repo/ui/styled-system/css";

export const mobileMenuContainer = cva({
  base: { display: "flex", flexDirection: "column", gap: "1", width: "100%" },
});

/** A labelled group of drawer rows ("Savings and pension"), a quiet heading over its pages. */
export const mobileSection = cva({
  base: { display: "flex", flexDirection: "column", gap: "1" },
  variants: {
    // A group the tablet top bar shows inline: left out of the drawer from navInline.
    hideFromNavInline: { true: { _navInline: { display: "none" } }, false: {} },
  },
  defaultVariants: { hideFromNavInline: false },
});

export const mobileSectionHeading = cva({
  base: {
    // Sentence case, no tracking (P7.3): a quiet group label, not an eyebrow.
    textStyle: "label.sm",
    color: "text.muted",
    padding: "10px 16px 4px",
    marginTop: "1",
  },
});

export const dropdownContainer = cva({
  base: { position: "relative", display: "inline-flex", alignItems: "center" },
});

export const triggerIconSlot = cva({
  base: { display: "inline-flex", alignItems: "center", marginRight: "1.5" },
});

export const triggerChevron = cva({
  base: {
    marginLeft: "1.5",
    opacity: 0.75,
    _motionSafe: {
      transitionProperty: "transform",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
  },
  variants: { open: { true: { transform: "rotate(180deg)" }, false: {} } },
  defaultVariants: { open: false },
});

export const activeChildDot = cva({
  base: {
    width: "6px",
    height: "6px",
    borderRadius: "full",
    backgroundColor: "primary",
    marginLeft: "1.5",
    flexShrink: 0,
  },
});

export const flyoutPanel = cva({
  base: {
    position: "absolute",
    top: "calc(100% + 10px)",
    left: "0",
    minWidth: "290px",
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

export const flyoutItem = cva({
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "3",
    padding: "10px 12px",
    borderRadius: "lg",
    textDecoration: "none",
    color: "text.primary",
    backgroundColor: "transparent",
    _motionSafe: {
      transitionProperty: "background-color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
    },
    _hover: { backgroundColor: "surface.subtle" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "-2px",
    },
  },
  variants: { active: { true: { backgroundColor: "primary.subtle" }, false: {} } },
  defaultVariants: { active: false },
});

export const flyoutIconBox = cva({
  base: {
    width: "36px",
    height: "36px",
    borderRadius: "lg",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    backgroundColor: "primary.subtle",
    color: "primary",
  },
});

export const flyoutText = cva({
  base: { display: "flex", flexDirection: "column", gap: "0.5" },
});

export const flyoutLabel = cva({
  base: { textStyle: "label.md", lineHeight: 1.25 },
});

export const flyoutDescription = cva({
  base: { textStyle: "body.sm", color: "text.muted", lineHeight: 1.35 },
});

/** Desktop row of links and dropdown triggers. */
export const desktopGroup = cva({
  base: { display: "flex", flexDirection: "row", alignItems: "center", gap: "2" },
});

/**
 * Hover is a lighter version of the current page's pill (app redesign W4, prototype r4 section
 * 6): the mint fill at about half strength with the pill's lit edge, on a device that hovers.
 * Shared by the top bar and the drawer; the current page keeps its own pill.
 */
export const navPillHover = {
  "@media (hover: hover)": {
    "&:not([aria-current='page']):hover": {
      bg: "color-mix(in oklab, token(colors.primary.subtle) 55%, transparent)",
      boxShadow: "navPill",
      color: "primary",
    },
  },
} as const;

/** The current page's raised mint pill, as the top bar draws it (W1, spec 2.11). */
export const navPillCurrent = {
  bg: "primary.subtle",
  backgroundImage: "token(gradients.navPill)",
  boxShadow: "navPill",
  color: "primary",
  _highContrast: { backgroundImage: "none" },
} as const;

/** A top bar link or group trigger: the button recipe's look plus the lighter pill on hover. */
export const desktopLink = cva({
  base: navPillHover,
});

/** Drawer link: full width, left aligned, 48px tall for touch. */
export const mobileLink = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-start",
    width: "100%",
    minHeight: "12",
    px: "3",
    py: "2",
    borderRadius: "lg",
    textStyle: "body.md",
    fontWeight: "medium",
    color: "text.primary",
    textDecoration: "none",
    gap: "3",
    bg: "transparent",
    borderWidth: 0,
    cursor: "pointer",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    ...navPillHover,
  },
  variants: {
    active: {
      true: { ...navPillCurrent, fontWeight: "bold" },
      false: {},
    },
  },
});

export const linkIcon = cva({
  base: { display: "inline-flex", alignItems: "center" },
});
