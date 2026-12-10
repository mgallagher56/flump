import { sva } from "../../../styled-system/css";

/**
 * E17 5A section header: tile, then the title over one line of description. The tile aligns to the
 * top so a description that wraps on a phone does not centre the tile against two lines. Midnight
 * and Mint: the header sits on a 2px rule in border.section (the dark ink in light, >= 3:1 in both
 * themes), so sections are clearly separated.
 */
export const sectionHeader = sva({
  slots: ["root", "text", "titleRow", "description", "action"],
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
    // The title addon (an info tip or a badge) stays beside the title: the title wraps as text
    // instead. With a wrapping row, a title wider than the row pushed the addon onto a line of
    // its own under the title (the budget page's "How long your money lasts" at 390px).
    // The addon must stay icon-sized (an info tip, a working button): it never shrinks or wraps.
    titleRow: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      minWidth: "0",
      "& > :first-child": { minWidth: "0", overflowWrap: "anywhere" },
      "& > :not(:first-child)": { flexShrink: "0" },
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
  },
});
