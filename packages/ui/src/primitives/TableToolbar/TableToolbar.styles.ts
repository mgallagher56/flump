import { cva } from "../../../styled-system/css";

/**
 * The bar above a `<Table>`. `wrap` (default): a search field, then any filter controls, wrapping
 * at 375. `grid`: every control fills an equal column (one, two from `sm`, three from `lg`).
 */
export const tableToolbar = cva({
  base: { marginBlockEnd: "4" },
  variants: {
    layout: {
      wrap: { display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "4" },
      grid: {
        display: "grid",
        gridTemplateColumns: {
          base: "1fr",
          sm: "repeat(2, minmax(0, 1fr))",
          lg: "repeat(3, minmax(0, 1fr))",
        },
        alignItems: "end",
        gap: "4",
      },
    },
  },
  defaultVariants: { layout: "wrap" },
});

/** On a wrapping bar the search grows to 320px; in a grid it fills its column like the filters. */
export const tableSearchField = cva({
  base: { minWidth: "0" },
  variants: {
    layout: {
      wrap: { flex: "1 1 200px", maxWidth: "320px" },
      grid: {},
    },
  },
  defaultVariants: { layout: "wrap" },
});
