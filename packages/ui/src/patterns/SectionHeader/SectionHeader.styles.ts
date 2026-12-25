import { sva } from "../../../styled-system/css";

/**
 * E17 5A section header: tile, then the title over one line of description. The tile aligns to the
 * top so a description that wraps on a phone does not centre the tile against two lines. Midnight
 * and Mint: the header sits on a 2px rule in border.section, a quiet line
 * in both themes: the tile, the title and the space above separate the sections.
 */
export const sectionHeader = sva({
  slots: ["root", "body", "text", "titleRow", "description", "action"],
  base: {
    root: {
      display: "flex",
      alignItems: "flex-start",
      gap: "3",
      minWidth: "0",
      color: "text.primary",
    },
    // The text, then the actions: beside it when both fit, under it otherwise (320px, 200% text).
    body: {
      display: "flex",
      flexWrap: "wrap",
      // The text keeps to the top, beside the tile; the actions centre on the line (below).
      alignItems: "flex-start",
      columnGap: "3",
      rowGap: "2",
      flex: "1 1 auto",
      minWidth: "0",
    },
    // Grows into the room the actions leave. Below 9rem (in rem, so it follows text size) the
    // actions drop to their own line instead of squeezing the title.
    text: {
      display: "flex",
      flexDirection: "column",
      gap: "0.5",
      flex: "1 1 0",
      minWidth: "min(100%, 9rem)",
    },
    // The title addon (an info tip or a badge) stays beside the title: the title wraps as text
    // instead. With a wrapping row, a title wider than the row pushed the addon onto a line of
    // its own under the title (the budget page's "How long your money lasts" at 390px).
    // The addon must stay icon-sized (an info tip, a working button): it never shrinks or wraps.
    // At least as tall as the 40px tile and centred, so the title sits level with the tile whether
    // or not a description follows (the title line alone is shorter than the tile and used to ride
    // high against it).
    titleRow: {
      display: "flex",
      alignItems: "center",
      minHeight: "40px",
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
    // The page's main action, then any quiet action, in reading order; they wrap among
    // themselves rather than overflow.
    action: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "3",
      flex: "0 1 auto",
      alignSelf: "center",
      minWidth: "0",
      maxWidth: "100%",
    },
  },
  variants: {
    /** The 2px rule under the header. Off where the heading sits beside its content. */
    ruled: {
      true: {
        root: {
          pb: "3",
          borderBottomWidth: "2px",
          borderBottomStyle: "solid",
          borderBottomColor: "border.section",
        },
      },
      false: {},
    },
    /** Holds only the page's main action, which is drawn from md: no empty slot on a phone. */
    wideOnly: {
      true: { action: { display: { base: "none", md: "flex" } } },
      false: {},
    },
  },
  defaultVariants: { ruled: true, wideOnly: false },
});
