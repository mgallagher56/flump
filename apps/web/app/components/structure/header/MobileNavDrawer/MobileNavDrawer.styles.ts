import { cva } from "@repo/ui/styled-system/css";
import { navDrawerFillHover, navPillCurrent } from "~/components/navigation/navPill.styles";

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

/**
 * A footer tile's text column: the label with its "Coming soon" tag stacked beneath it, so the tag
 * never squeezes the label to a letter a line in a narrow tile.
 */
export const footerGridText = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "1",
    minWidth: 0,
    flex: "1",
  },
});

/** A footer tile's label: it may shrink and wrap inside its tile, never run past the border. */
export const footerGridLabel = cva({
  base: { minWidth: 0, overflowWrap: "break-word" },
});

/**
 * A footer destination: a small bordered tile on the canvas, 50px tall as the prototype's (12px
 * above and below the 24px stamp), never under the 44px target.
 */
export const footerGridLink = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "2",
    minHeight: "11",
    minWidth: 0,
    px: "2.5",
    py: "3",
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
    ...navDrawerFillHover,
  },
  variants: {
    active: {
      true: { ...navPillCurrent, fontWeight: "bold" },
      false: {},
    },
    /** Left out where the header or the phone bar already shows the row (`drawerFooterRows`). */
    hide: {
      navInline: { _navInline: { display: "none" } },
      navCollapsed: { _navCollapsed: { display: "none" } },
    },
  },
});

/**
 * The sign-out form sits apart at the drawer's foot, the footer's own 12px gap below the footer
 * set, as close under the tiles as the prototype's Sign out.
 */
export const signOutForm = cva({
  base: { display: "flex", width: "100%", margin: "0" },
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
    ...navDrawerFillHover,
  },
});
