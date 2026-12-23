import { cva } from "@repo/ui/styled-system/css";

/** Text led by stamps, with a hairline between: down a column, or `across` where there is room. */
export const stampList = cva({
  base: { listStyle: "none", margin: 0, padding: 0, display: "grid" },
  variants: {
    layout: {
      down: {},
      across: { lg: { gridAutoFlow: "column", gridAutoColumns: "minmax(0, 1fr)" } },
    },
  },
  defaultVariants: { layout: "down" },
});

export const stampRow = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "40px minmax(0, 1fr)",
    columnGap: "4",
    alignItems: "center",
    py: "3",
    textStyle: "body.md",
    color: "text.primary",
    "&:first-child": { pt: 0 },
    "&:last-child": { pb: 0 },
    "&:not(:first-child)": {
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "border.subtle",
    },
  },
  variants: {
    layout: {
      down: {},
      across: {
        lg: {
          py: 0,
          px: "6",
          "&:first-child": { pl: 0 },
          "&:last-child": { pr: 0 },
          "&:not(:first-child)": {
            borderTopWidth: 0,
            borderLeftWidth: "1px",
            borderLeftStyle: "solid",
            borderLeftColor: "border.subtle",
          },
        },
      },
    },
  },
  defaultVariants: { layout: "down" },
});
