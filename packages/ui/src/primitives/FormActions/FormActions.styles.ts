import { sva } from "../../../styled-system/css";

/**
 * The buttons that finish a form or dialog. Phone: one column, full width, primary on top and any
 * leading (destructive) action last. From `sm`: one row, the leading action at the start and the
 * main group at the end. When the row is too narrow the main group moves to its own line as a
 * whole, so Cancel never parts from the primary. Every gap is 12px, wrapped or not.
 */
export const formActionsRecipe = sva({
  slots: ["root", "leading", "main"],
  base: {
    root: {
      display: "flex",
      flexDirection: { base: "column-reverse", sm: "row" },
      flexWrap: { sm: "wrap" },
      alignItems: { base: "stretch", sm: "center" },
      justifyContent: "flex-end",
      gap: "3",
    },
    leading: {
      display: "flex",
      flexDirection: { base: "column", sm: "row" },
      gap: "3",
      marginInlineEnd: { sm: "auto" },
      "& > *": { width: { base: "100%", sm: "auto" } },
    },
    main: {
      display: "flex",
      flexDirection: { base: "column-reverse", sm: "row" },
      flexWrap: { sm: "wrap" },
      justifyContent: "flex-end",
      gap: "3",
      "& > *": { width: { base: "100%", sm: "auto" } },
    },
  },
});
