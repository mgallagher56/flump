import { sva } from "../../../styled-system/css";

/**
 * E17 5A section header: tile, then the title over one line of description. The tile aligns to the
 * top so a description that wraps on a phone does not centre the tile against two lines. Midnight
 * and Mint: the header sits on a 2px rule in border.section (the dark ink in light, >= 3:1 in both
 * themes), so sections are clearly separated.
 */
export const sectionHeader = sva({
  slots: ["root", "text", "titleRow", "description", "action", "toggle", "chevron", "summary"],
  base: {
    root: {
      display: "flex",
      alignItems: "flex-start",
      gap: "3",
      minWidth: "0",
      color: "text.primary",
      pb: "3",
      borderBottomWidth: "2px",
      borderBottomStyle: "solid",
      borderBottomColor: "border.section",
    },
    text: {
      display: "flex",
      flexDirection: "column",
      gap: "0.5",
      flex: "1 1 auto",
      minWidth: "0",
    },
    titleRow: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "2",
      // App redesign 2.14: a section title is 20px, 24px on a wide screen (the prototype grows it
      // fluidly from 20 to 24px; steps on the type scale here), with the heading tracking.
      "& h2": { fontSize: { base: "xl", lg: "2xl" }, letterSpacing: "heading" },
    },
    description: {
      margin: "0",
      color: "text.secondary",
      textStyle: "body.sm",
      maxWidth: "60ch",
    },
    action: {
      flexShrink: "0",
      alignSelf: "center",
    },
    /**
     * The title as a disclosure button: it looks like the heading, with a chevron after it. It
     * wraps at 200% text, the chevron staying with the last word, and keeps a 44px target.
     */
    toggle: {
      display: "inline-flex",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: "2",
      minHeight: "touch",
      p: "0",
      margin: "0",
      border: "none",
      borderRadius: "md",
      backgroundColor: "transparent",
      color: "inherit",
      font: "inherit",
      letterSpacing: "inherit",
      textAlign: "left",
      cursor: "pointer",
      _hover: { textDecoration: "underline", textUnderlineOffset: "0.2em" },
      _focusVisible: {
        outline: "2px solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
      },
    },
    chevron: {
      display: "inline-flex",
      flexShrink: "0",
      color: "text.secondary",
      _motionSafe: { transition: "transform token(durations.base) token(easings.standard)" },
      "[aria-expanded='true'] > &": { transform: "rotate(180deg)" },
    },
    summary: {
      flexBasis: "100%",
      color: "text.secondary",
      textStyle: "body.sm",
      fontWeight: "normal",
      letterSpacing: "normal",
    },
  },
});
