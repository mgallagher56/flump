/**
 * The header's Pause motion button (W1 spec 5.4). Under 48rem a 44px round button with its label
 * visually hidden; from 48rem a pill with the label showing, 36px high for a mouse or pen and 44px
 * on any touch screen (UX-GUIDELINES A5). Paused, it takes the primary ink and edge and shows the
 * Play glyph in place of Pause. Both follow `html[data-motion=reduce]`, which the pre-paint script
 * sets from storage, not `aria-pressed`, which the server renders false: so a stored pause looks
 * pressed from the first paint and nothing flips at hydration.
 *
 * From navWide to navRoomy (1024 to 1343px) every nav group is inline and the label's 95px is the
 * room "Debt and borrowing" needs, so there the button is the 44px round one again, its label
 * visually hidden (a deviation from the prototype, which moves the groups into the menu there).
 *
 * It hides itself before script runs wherever no orb would move: under the device's reduced
 * motion, on a page with no orb group (one with no page header), and on a page whose orbs rest
 * behind its first card: from 48rem, or 64rem on Settings (`panda.config.ts` joins the two).
 *
 * Global CSS keyed on the button's `data-pause-motion`, added by the web app's Panda config, so no
 * style object ships in any page's script (app redesign G11). A caller's class still outranks it.
 */
const FINE_POINTER_WIDE = "@media (min-width: 48rem) and (hover: hover) and (pointer: fine)";

/** A tablet's bar at large text, in rem against the bar (as AddButton.styles): the round button again. */
const LARGE_TEXT_BAR = "@container top-bar (max-width: 40rem)";

const pauseMotionButton = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "1.5",
  flexShrink: "0",
  width: "44px",
  height: "44px",
  minHeight: "44px",
  padding: "0",
  borderRadius: "full",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border",
  backgroundColor: "transparent",
  color: "text.primary",
  textStyle: "label.md",
  lineHeight: "1",
  whiteSpace: "nowrap",
  cursor: "pointer",
  md: { width: "auto", height: "auto", paddingInline: "3" },
  _navWide: { width: "44px", height: "44px", paddingInline: "0" },
  _navRoomy: { width: "auto", height: "auto", paddingInline: "3" },
  [LARGE_TEXT_BAR]: { width: "44px", height: "44px", paddingInline: "0" },
  // The prototype's 36px pill, for a mouse or pen only: a touch screen keeps 44px (A5).
  [FINE_POINTER_WIDE]: { minHeight: "36px" },
  "html[data-motion=reduce] &": { borderColor: "primary", color: "primary" },
  "& > [data-glyph]": { display: "inline-flex" },
  "html:not([data-motion=reduce]) & > [data-glyph=play]": { display: "none" },
  "html[data-motion=reduce] & > [data-glyph=pause]": { display: "none" },
  _focusVisible: {
    outline: "2px solid",
    outlineColor: "border.focusRing",
    outlineOffset: "2px",
  },
  _motionReduce: { display: "none" },
  "html:not(:has([data-orb-group])) &": { display: "none" },
};

/** The label (the one span with no glyph): always the accessible name; on screen from 48rem, except navWide to navRoomy. */
const pauseMotionLabel = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
  md: {
    position: "static",
    width: "auto",
    height: "auto",
    overflow: "visible",
    clipPath: "none",
  },
  _navWide: {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
  },
  _navRoomy: {
    position: "static",
    width: "auto",
    height: "auto",
    overflow: "visible",
    clipPath: "none",
  },
  [LARGE_TEXT_BAR]: {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
  },
};

export const pauseMotionGlobalCss = {
  "[data-pause-motion]": pauseMotionButton,
  "[data-pause-motion] > span:not([data-glyph])": pauseMotionLabel,
};
