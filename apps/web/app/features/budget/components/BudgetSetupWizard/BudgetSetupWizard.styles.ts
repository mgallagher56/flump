import { cva } from "@repo/ui/styled-system/css";

export const wizardRoot = cva({
  base: {
    maxWidth: "720px",
    width: "100%",
    marginX: "auto",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  variants: { wide: { true: { maxWidth: "1080px" } } },
});

export const stepList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: "6px",
    display: "flex",
    gap: "4px",
    overflowX: "auto",
    backgroundColor: "surface.sunken",
    borderRadius: "xl",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
  },
});

export const stepItem = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    flexShrink: 0,
    paddingX: "12px",
    minHeight: "32px",
    borderRadius: "lg",
    textStyle: "label.sm",
    color: "text.muted",
  },
  variants: {
    state: {
      current: {
        backgroundColor: "surface.card",
        color: "text.primary",
        boxShadow: "xs",
        fontWeight: "semibold",
      },
      done: { color: "status.positive.text" },
      todo: {},
    },
  },
  defaultVariants: { state: "todo" },
});

/** Tall enough for the wizard to keep one height: above it, the steps' card scrolls inside. */
const TALL_ENOUGH = "@media screen and (min-height: 40em)";

/**
 * The step card keeps one height on every step, so Back and Next stay put as the steps change; a
 * longer step scrolls inside it (`stepScroll`). The height leaves room in the viewport for the top
 * bar, the progress bar, the step list and the Back and Next row (plus the phone's bottom bar),
 * and is set in rem so it grows with the text size. Under 40em tall (a phone on its side, or
 * large text or zoom), a fixed height would leave a sliver, so the card takes its content's
 * height and the page scrolls as it did before.
 */
export const stepCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    // The scroll box's focus ring, drawn on the card around it, outside the faded edges.
    "&:has(> :focus-visible)": {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
  variants: {
    /** The tick list: as tall as what it holds, so the page scrolls and no cost is hidden. */
    grows: {
      false: {
        [TALL_ENOUGH]: {
          height: {
            base: "clamp(20rem, 100dvh - 21rem, 38rem)",
            md: "clamp(20rem, 100dvh - 17rem, 38rem)",
          },
        },
      },
    },
  },
  defaultVariants: { grows: false },
});

/**
 * The scrolling part of the step card, padded as a `Card padding="lg"`. Its edges fade where more
 * content is hidden (`data-more-above`, `data-more-below`), so it is plain that it scrolls even
 * where the browser hides the scroll bar.
 */
export const stepScroll = cva({
  base: {
    flex: "1 1 auto",
    minHeight: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    p: { base: "20px", md: "28px" },
    "--fade-top": "0px",
    "--fade-bottom": "0px",
    maskImage:
      "linear-gradient(to bottom, transparent 0, black var(--fade-top), black calc(100% - var(--fade-bottom)), transparent 100%)",
    "&[data-more-above=true]": { "--fade-top": "24px" },
    "&[data-more-below=true]": { "--fade-bottom": "24px" },
    // What is scrolled to (tabbing, a new row) stops clear of the faded edges.
    scrollPaddingBlock: "24px",
    // The mask would fade a ring drawn here, so the card draws it (`stepCard`).
    _focusVisible: { outline: "none" },
  },
});

export const stepBody = cva({
  base: { display: "flex", flexDirection: "column", gap: "24px" },
});

/**
 * One step's content: the rows, the account suggestions, the add button or form and the tip, a
 * stack 16px apart. Each part used to bring its own top margin, or none, so the add button sat
 * flush under the suggestions and the tip 16px under the button.
 */
export const stepContent = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "stretch", gap: "16px" },
});

/** The add button keeps its own width in the stack. */
export const addButton = cva({
  base: { alignSelf: "flex-start" },
});

/** What Essential and Flexible mean, once on each spending step, under its description. */
export const essentialNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0, marginTop: "8px" },
});

export const stepTitle = cva({
  base: { textStyle: "heading.lg", color: "text.primary", margin: 0 },
});

export const stepDescription = cva({
  base: { textStyle: "body.md", color: "text.muted", margin: 0, marginTop: "4px" },
});

export const pointList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: "20px",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    borderRadius: "lg",
    backgroundColor: "primary.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "primary.border",
  },
});

export const pointRow = cva({
  base: {
    display: "flex",
    gap: "12px",
    alignItems: "flex-start",
    textStyle: "body.md",
    color: "text.primary",
  },
});

export const pointIcon = cva({
  base: { color: "primary", flexShrink: 0, marginTop: "2px", display: "inline-flex" },
});

export const choiceCard = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    gap: "16px",
    padding: "20px",
    borderRadius: "xl",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    backgroundColor: "surface.card",
  },
  variants: {
    featured: {
      true: { borderColor: "primary.border", backgroundColor: "primary.subtle" },
      false: {},
    },
  },
  defaultVariants: { featured: false },
});

export const choiceTitle = cva({
  base: { textStyle: "heading.sm", color: "text.primary", margin: 0 },
});

export const choiceText = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0, marginTop: "6px" },
});

export const entryList = cva({
  base: { display: "flex", flexDirection: "column" },
});

export const emptyNote = cva({
  base: {
    textStyle: "body.sm",
    color: "text.muted",
    textAlign: "center",
    paddingY: "16px",
    margin: 0,
  },
});

export const callout = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "12px",
    padding: "14px 16px",
    borderRadius: "lg",
    backgroundColor: "surface.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    color: "text.primary",
    textStyle: "body.sm",
  },
});

export const calloutText = cva({
  base: { margin: 0, fontVariantNumeric: "tabular-nums" },
});

export const addPanel = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
    borderRadius: "lg",
    borderWidth: "1px",
    borderStyle: "dashed",
    borderColor: "primary.border",
    backgroundColor: "surface.subtle",
  },
});

export const addRow = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", sm: "minmax(0, 1fr) 160px" },
    gap: "12px",
  },
});

export const addActions = cva({
  base: { display: "flex", justifyContent: "flex-end", gap: "8px", flexWrap: "wrap" },
});

export const tipBox = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "14px 16px",
    borderRadius: "lg",
    backgroundColor: "primary.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "primary.border",
    textStyle: "body.sm",
    color: "text.primary",
  },
});

export const tipLink = cva({
  base: {
    color: "primary",
    fontWeight: "semibold",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
  },
});

export const summaryRows = cva({
  base: { display: "flex", flexDirection: "column", gap: "12px" },
});

export const summaryRow = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    padding: "14px 18px",
    borderRadius: "lg",
    backgroundColor: "surface.subtle",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.subtle",
    textStyle: "label.md",
    color: "text.primary",
  },
});

export const summaryNote = cva({
  base: { textStyle: "body.sm", color: "text.muted", margin: 0 },
});

export const navRow = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
  },
});

export const navRight = cva({
  base: { display: "flex", alignItems: "center", gap: "12px" },
});
