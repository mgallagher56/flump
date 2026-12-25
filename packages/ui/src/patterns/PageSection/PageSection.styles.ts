import { sva } from "../../../styled-system/css";

/**
 * E17 5A: a section is its header, then its content 20px below its rule (owner, 10 Dec 2026: 12px
 * read as tight). Sections sit 36px apart.
 */
export const pageSection = sva({
  slots: ["root", "content"],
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
    },
  },
  variants: {
    /** Settings (owner, 23 Dec 2026): the header in a column beside its content from lg. */
    beside: {
      true: {
        root: {
          display: { base: "flex", lg: "grid" },
          gridTemplateColumns: { lg: "minmax(0, 1fr) minmax(0, 2fr)" },
          alignItems: { lg: "start" },
          gap: { base: "4", lg: "8" },
        },
        content: { position: "relative", isolation: "isolate" },
      },
      false: {},
    },
  },
  defaultVariants: { beside: false },
});
