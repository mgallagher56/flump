import { cva } from "@repo/ui/styled-system/css";
import { navPillCurrent, navPillHover } from "~/components/navigation/NavMenu/NavMenu.styles";

export const footerRow = cva({
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "3" },
});

/** Settings, Connect AI and Calculators: a compact two-column set (prototype r4 section 2). */
export const footerGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "1.5",
  },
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
    fontWeight: "semibold",
    color: "text.primary",
    textDecoration: "none",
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

/** The sign-out form sits apart at the drawer's foot, below the footer set. */
export const signOutForm = cva({
  base: { display: "flex", width: "100%", margin: "0", marginTop: "1" },
});

/** Sign out: a quiet full-width row with its stamp, never drawn as current. */
export const signOutButton = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "3",
    width: "100%",
    minHeight: "11",
    px: "3",
    py: "2",
    borderRadius: "lg",
    bg: "transparent",
    borderWidth: 0,
    textStyle: "body.sm",
    fontWeight: "semibold",
    color: "text.primary",
    cursor: "pointer",
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
    ...navPillHover,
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
