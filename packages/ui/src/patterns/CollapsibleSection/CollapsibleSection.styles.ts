import { sva } from "../../../styled-system/css";

/** `PageSection`'s spacing (E17 5A): the header, then the content 20px below its rule. */
export const collapsibleSection = sva({
  slots: ["root", "content", "toggle", "lastWord", "chevron", "summary"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "5",
      minWidth: "0",
    },
    content: {
      display: "flex",
      flexDirection: "column",
      gap: "4",
      minWidth: "0",
      // Closed hides the content on screen; printing shows every section.
      "&[data-state='closed']": { display: "none", _print: { display: "flex" } },
      // A fade when the reader opens a section, only under motion-safe (STYLE-GUIDE 11).
      "&[data-animate][data-state='open']": {
        _motionSafe: {
          animationName: "fadeIn",
          animationDuration: "base",
          animationTimingFunction: "enter",
        },
      },
    },
    /**
     * The title as a disclosure button: it looks like the heading, with a chevron after the last
     * word. Inline-block, so the title wraps as text at 200% and the chevron follows it; 44px tall.
     */
    toggle: {
      display: "inline-block",
      minHeight: "touch",
      p: "0",
      margin: "0",
      border: "none",
      borderRadius: "md",
      backgroundColor: "transparent",
      color: "inherit",
      font: "inherit",
      letterSpacing: "inherit",
      // Browsers reset word spacing on a button, which `font: inherit` does not cover.
      wordSpacing: "inherit",
      textAlign: "left",
      cursor: "pointer",
      _hover: { textDecoration: "underline", textUnderlineOffset: "0.2em" },
      _focusVisible: {
        outline: "2px solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
      },
    },
    lastWord: { whiteSpace: "nowrap" },
    /** The closed summary holds counts and figures ("12 months recorded"): tabular numbers. */
    summary: { fontVariantNumeric: "tabular-nums" },
    chevron: {
      display: "inline-flex",
      verticalAlign: "middle",
      marginInlineStart: "2",
      color: "text.secondary",
      _motionSafe: { transition: "transform token(durations.base) token(easings.standard)" },
      // The chevron sits in the last-word span, so any descendant of the open button.
      "[aria-expanded='true'] &": { transform: "rotate(180deg)" },
    },
  },
});
