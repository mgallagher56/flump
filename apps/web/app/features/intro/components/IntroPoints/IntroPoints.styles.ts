import { sva } from "@repo/ui/styled-system/css";

/** The intro's words beside its picture: an area chip, the heading and two or three ticked points. */
export const introPointsRecipe = sva({
  slots: ["root", "chip", "heading", "list", "point", "tick"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
    chip: {
      display: "inline-flex",
      alignItems: "center",
      gap: "2",
      alignSelf: "flex-start",
      paddingBlock: "0.5",
      paddingInlineStart: "0.5",
      paddingInlineEnd: "3",
      borderRadius: "full",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "border.subtle",
      backgroundColor: "surface.card",
      color: "text.primary",
      textStyle: "label.md",
    },
    heading: { margin: 0, color: "text.primary", textWrap: "balance" },
    list: {
      listStyle: "none",
      margin: 0,
      padding: 0,
      display: "flex",
      flexDirection: "column",
      gap: "2.5",
    },
    point: {
      display: "flex",
      gap: "2.5",
      alignItems: "flex-start",
      textStyle: "body.lg",
      color: "text.secondary",
    },
    // A flex box exactly one line tall (`1lh`, the point's own line height), the glyph centred in it.
    // As an inline box the wrapper grew to a whole line with the glyph on its baseline, and the old
    // margin then pushed the tick a further 4px below the first line's centre.
    tick: { flex: "none", display: "flex", alignItems: "center", height: "1lh", color: "primary" },
  },
  variants: {
    size: {
      /** The tour's page heading. */
      page: { heading: { textStyle: "pageTitle" } },
      /** A dialog's heading (a section's intro, a page's help). */
      dialog: { heading: { textStyle: "heading.xl" }, point: { textStyle: "body.md" } },
    },
  },
  defaultVariants: { size: "page" },
});
