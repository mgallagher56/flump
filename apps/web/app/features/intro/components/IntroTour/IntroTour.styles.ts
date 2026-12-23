import { sva } from "@repo/ui/styled-system/css";

/**
 * The tour before set-up (design canvas "Flump intro for new users", 16 Dec 2026): the logo bar
 * with "Skip", then the example picture on a grained card beside the words from md, or
 * stacked over them on a phone, with the buttons at the foot of the screen.
 */
export const introTourRecipe = sva({
  slots: [
    "root",
    "bar",
    "brand",
    "skip",
    "body",
    "art",
    "logo",
    "words",
    "counter",
    "dots",
    "dot",
    "count",
    "heading",
    "tagline",
    "line",
    "chips",
    "chip",
    "note",
    "error",
    "actions",
    "next",
  ],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: { base: "4", md: "10" },
      minHeight: {
        // The screen less the shell's own space over and under the page (root.tsx).
        base: "calc(100dvh - token(spacing.4) - token(spacing.page.section) - env(safe-area-inset-bottom, 0px))",
        md: "calc(100dvh - token(spacing.6) - token(spacing.page.section))",
      },
      color: "text.primary",
    },
    bar: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "4",
      paddingBottom: { base: "0", md: "4" },
      borderBottomWidth: { base: "0", md: "1px" },
      borderBottomStyle: "solid",
      borderBottomColor: "border.subtle",
    },
    brand: {
      display: "inline-flex",
      alignItems: "center",
      gap: "2",
      textStyle: "heading.md",
      color: "text.primary",
    },
    skip: { marginInlineStart: "auto" },
    body: {
      flex: "1 1 auto",
      display: "grid",
      gap: { base: "6", md: "16" },
      gridTemplateColumns: { base: "minmax(0, 1fr)", md: "minmax(0, 30rem) minmax(0, 34rem)" },
      // The words take the row's whole height, so the buttons at their foot stay where they are
      // from one screen to the next (owner, 22 December 2026): at the foot of a phone's screen,
      // and level with the picture's foot from md.
      gridTemplateRows: { base: "auto minmax(0, 1fr)", md: "auto" },
      justifyContent: "center",
      alignContent: { md: "start" },
      // The question has no picture: one column, centred.
      "&[data-wide]": {
        gridTemplateColumns: "minmax(0, 46rem)",
        gridTemplateRows: "minmax(0, 1fr)",
      },
    },
    art: {
      alignSelf: "start",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      width: "100%",
      maxWidth: "md",
      marginInline: "auto",
      // One height for every picture on a phone, the tallest one's, so the words under it start at
      // one place.
      minHeight: { base: "20.5rem", md: "0" },
      aspectRatio: { md: "8 / 9" },
      padding: { base: "4", md: "8" },
    },
    // The welcome's picture is the logo, drawn large: its bubbles are vector art, so they scale.
    logo: {
      display: "flex",
      paddingBlock: { base: "10", md: "0" },
      transform: { base: "scale(1.5)", md: "scale(2.5)" },
    },
    words: {
      display: "flex",
      flexDirection: "column",
      gap: "5",
      minWidth: 0,
      // The longest area's words and the buttons, on a screen too short to spare the room.
      minHeight: { base: "24.5rem", md: "30rem" },
      paddingTop: { md: "10" },
    },
    counter: {
      display: "flex",
      alignItems: "center",
      gap: "3",
      margin: 0,
      textStyle: "label.md",
      color: "text.secondary",
      fontVariantNumeric: "tabular-nums",
    },
    dots: { display: "inline-flex", alignItems: "center", gap: "1.5" },
    dot: {
      width: "2",
      height: "2",
      borderRadius: "full",
      backgroundColor: "border.subtle",
      // A graphic-only fill with no text on it: `chart.primary` is the same mint as `primary` and is
      // the sanctioned token for such fills, as in CarouselDots (AGENTS.md section 2).
      "&[data-current]": { width: "6", backgroundColor: "chart.primary" },
      _motionSafe: {
        transitionProperty: "width, background-color",
        transitionDuration: "base",
        transitionTimingFunction: "settle",
      },
    },
    count: {},
    heading: { margin: 0, textStyle: "pageTitle", color: "text.primary", textWrap: "balance" },
    tagline: { margin: 0, textStyle: "heading.lg", color: "primary" },
    line: { margin: 0, textStyle: "body.lg", color: "text.secondary" },
    chips: {
      listStyle: "none",
      margin: 0,
      padding: 0,
      display: "flex",
      flexWrap: "wrap",
      gap: "2",
    },
    chip: {
      paddingBlock: "1.5",
      paddingInline: "3",
      borderRadius: "full",
      backgroundColor: "surface.subtle",
      color: "text.primary",
      textStyle: "label.md",
    },
    note: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
    error: { margin: 0 },
    actions: {
      display: "flex",
      gap: "3",
      marginTop: "auto",
      paddingTop: { base: "4", md: "0" },
      // Two long labels: one under the other on a phone.
      "&[data-stacked]": { flexDirection: { base: "column", md: "row" } },
    },
    next: { flex: { base: "1 1 auto", md: "none" } },
  },
});
