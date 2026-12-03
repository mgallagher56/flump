import { cva } from "@repo/ui/styled-system/css";
import { navPillCurrent } from "~/components/navigation/navPill.styles";

/**
 * Hover in the drawer is a fill only (coordinator ruling, 3 Dec 2026): surface.subtle under
 * text.primary, a proven pair in both themes, with no edge, outline or mint ink, so it never reads
 * as the current tile's raised pill. The top bar keeps the lighter pill.
 */
const drawerFillHover = {
  "@media (hover: hover)": {
    "&:not([aria-current='page']):hover": { bg: "surface.subtle", color: "text.primary" },
  },
} as const;

export const footerRow = cva({
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "3" },
});

/**
 * Settings, Connect AI and Calculators: a compact two-column set (prototype r4 section 2). A tile
 * needs about 8.5rem to hold "Calculators" on one line (20px padding, 2px border, the 24px stamp,
 * an 8px gap and the word at about 80px), so the set is two columns while two such tiles fit and
 * one column below. A 390px phone gives the drawer 299px of room: two columns. A 320px phone gives
 * 240px: one column, where two would leave the word 63px and run it past the border. In rem, so
 * a larger text setting drops to one column sooner.
 */
export const footerGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr))",
    gap: "1.5",
  },
});

/** A footer tile's label: it may shrink and wrap inside its tile, never run past the border. */
export const footerGridLabel = cva({
  base: { minWidth: 0, overflowWrap: "break-word" },
});

/** A footer destination: a small bordered tile on the canvas, 44px tall. */
export const footerGridLink = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "2",
    minHeight: "11",
    minWidth: 0,
    px: "2.5",
    py: "2",
    borderRadius: "lg",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    bg: "surface.canvas",
    textStyle: "body.sm",
    fontWeight: "bold",
    color: "text.primary",
    textDecoration: "none",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    ...drawerFillHover,
  },
  variants: {
    active: {
      true: { ...navPillCurrent, fontWeight: "bold" },
      false: {},
    },
  },
});

/** The sign-out form sits apart at the drawer's foot, below the footer set. */
export const signOutForm = cva({
  base: { display: "flex", width: "100%", margin: "0", marginTop: "2" },
});

/** Sign out: a quiet full-width row with its stamp, 48px tall as before, never drawn as current. */
export const signOutButton = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "3",
    width: "100%",
    minHeight: "12",
    px: "3",
    py: "2",
    borderRadius: "lg",
    bg: "transparent",
    borderWidth: 0,
    textStyle: "body.md",
    fontWeight: "bold",
    color: "text.primary",
    cursor: "pointer",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    ...drawerFillHover,
  },
});

export const signUpLink = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "2",
    minHeight: "44px",
    paddingX: "3",
    marginBottom: "3",
    borderRadius: "md",
    backgroundColor: "primary.solid",
    color: "primary.foreground",
    textStyle: "label.md",
    fontWeight: "semibold",
    textDecoration: "none",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    "& span": { textStyle: "label.sm", fontWeight: "normal" },
  },
});
