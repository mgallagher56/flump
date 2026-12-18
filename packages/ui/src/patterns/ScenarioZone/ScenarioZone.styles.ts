import { sva } from "../../../styled-system/css";

/**
 * E16 4.4 scenario zone: lighter than the saved "Your details" card, so the illustration never
 * outweighs saved facts. No fill: the zone shows the page canvas through a 1px dashed outline, which
 * reads as "not saved" through shape and words, never colour alone. E17 5A: the outline is
 * `border.input` (3:1 or more on the canvas in both themes, where `border` was 1.3:1 and got lost),
 * and the outcome sits in the zone's one `ResultBlock`, beside the inputs from `md` up. A fill could not be quieter than
 * a card in both themes: `surface.subtle` sits below the card in light but above it
 * in dark, so in dark the zone outweighed "Your details", and
 * `surface.sunken` reads as a hole in dark. The canvas is the quietest surface in both. Never
 * `surface.hero`.
 */
export const scenarioZone = sva({
  slots: [
    "root",
    "header",
    "titleRow",
    "titleGroup",
    "intro",
    "basis",
    "body",
    "split",
    "result",
    "footer",
    "footerActions",
    "reset",
    "summary",
    "toggle",
    "chevron",
    "panel",
  ],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "4",
      backgroundColor: "transparent",
      borderWidth: "1px",
      borderStyle: "dashed",
      borderColor: "border.input",
      borderRadius: "2xl",
      color: "text.primary",
      minWidth: "0",
      p: { base: "4", md: "6" },
    },
    header: {
      display: "flex",
      flexDirection: "column",
      // 8px between the title row, the intro and the basis or summary (it was 4px and read as
      // congested); the toggle adds its own 8px, so the button sits 16px under the text.
      gap: "2",
    },
    /** One header row: title left, "Illustration, not saved" badge right (wraps under at 375). */
    titleRow: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "2",
    },
    /** Kept for consumers that styled the old title group; the title row now holds both. */
    titleGroup: {
      minWidth: "0",
    },
    /** The invitation under the heading: primary text, so it reads before the starting figures. */
    intro: {
      margin: "0",
      color: "text.primary",
      textStyle: "body.sm",
    },
    basis: {
      margin: "0",
      color: "text.secondary",
      textStyle: "body.sm",
      fontVariantNumeric: "tabular-nums",
    },
    /** Children sit on the zone surface: no nested card chrome or headings. */
    body: {
      display: "flex",
      flexDirection: "column",
      gap: "4",
      minWidth: "0",
    },
    /** Inputs then the result: stacked on a phone, 5 to 7 side by side from tablet width. */
    split: {
      display: "grid",
      gridTemplateColumns: { base: "minmax(0, 1fr)", md: "minmax(0, 5fr) minmax(0, 7fr)" },
      gap: { base: "4", md: "6" },
      alignItems: "start",
      minWidth: "0",
    },
    result: { minWidth: "0" },
    /** Reset, "Update your details" and the page's single notice. */
    footer: {
      display: "flex",
      flexDirection: "column",
      gap: "3",
    },
    footerActions: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "3",
      textStyle: "body.sm",
      color: "text.secondary",
      // A ghost button that leads the footer (Reset hidden) keeps its text at the zone's leading
      // edge: its own side padding (Button sm, px 4) would otherwise indent it.
      "& > [data-variant='ghost']:first-child": { marginInlineStart: "-4" },
      // "Update your details" is a standalone link (B5): teal, weight 600, no underline, whether
      // the page passes an anchor or a ghost button.
      "& > :is(a, [data-variant='ghost'])": {
        color: "primary",
        fontWeight: "semibold",
        textDecoration: "none",
      },
    },
    reset: {
      flexShrink: "0",
      gap: "1.5",
      _disabled: { cursor: "not-allowed" },
    },
    /** The one line a closed zone shows: its starting figures or the last illustration. */
    summary: {
      margin: "0",
      color: "text.secondary",
      textStyle: "body.sm",
      fontVariantNumeric: "tabular-nums",
    },
    /**
     * The disclosure button of a collapsible zone: the B14 small outline pill with a chevron (32px
     * high, `border.strong`, radius lg), the same look as `CollapsibleDrawer`'s quiet trigger.
     */
    toggle: {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: "1.5",
      height: "control.sm",
      mt: "2",
      px: "3",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.strong",
      borderRadius: "lg",
      backgroundColor: "transparent",
      color: "text.primary",
      textStyle: "label.sm",
      fontWeight: "semibold",
      textAlign: "left",
      cursor: "pointer",
      _motionSafe: {
        transition: "background-color token(durations.fast) token(easings.standard)",
      },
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
    chevron: {
      display: "inline-flex",
      flexShrink: "0",
      _motionSafe: { transition: "transform token(durations.base) token(easings.standard)" },
      "[aria-expanded='true'] > &": { transform: "rotate(180deg)" },
    },
    /**
     * Everything under the header. A disclosure arrives over `durations.base` with `easings.enter`
     * (STYLE-GUIDE 11, UX-GUIDELINES M2), a fade only and only under `_motionSafe`.
     */
    panel: {
      display: "flex",
      flexDirection: "column",
      gap: "4",
      minWidth: "0",
      _motionSafe: {
        animationName: "fadeIn",
        animationDuration: "base",
        animationTimingFunction: "enter",
      },
      _hidden: { display: "none" },
    },
  },
});
