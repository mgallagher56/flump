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
});
