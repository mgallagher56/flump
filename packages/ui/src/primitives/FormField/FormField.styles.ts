import { cva, sva } from "../../../styled-system/css";

/**
 * Two `FormField`s side by side from `sm`, one column below. From `sm` each field becomes a
 * subgrid of four rows (label, control, hint, error), so a label that wraps to two lines leaves
 * both controls on one top edge: the shorter label sits at the foot of its row, beside its
 * control. Empty rows take no space because the spacing is a margin on each present child, not a
 * row gap. Each field's control must render as one element (a `<datalist>` beside it counts as a
 * second).
 */
export const formFieldRowRecipe = cva({
  base: {
    display: "grid",
    // `minmax(0, 1fr)`, not `1fr`: a bare `1fr` grows to a field's min-content width.
    gridTemplateColumns: { base: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
    columnGap: "4",
    // From `sm` the fields' subgrid rows are the parent's rows, so a row gap there would put a
    // gutter round every empty hint and error row (24px of dead space under two plain fields).
    rowGap: { base: "4", sm: "0" },
    "& > *": {
      minWidth: 0,
      sm: {
        display: "grid",
        gridRow: "span 4",
        gridTemplateRows: "subgrid",
        gap: "0",
        "& > * + *": { marginTop: "1.5" },
      },
    },
    "& [data-field-label-row]": {
      sm: { alignSelf: "end" },
    },
  },
});

export const formFieldRecipe = sva({
  slots: ["root", "labelRow", "label", "required", "optional", "hint", "error", "errorText"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      gap: "1.5",
      minWidth: 0,
    },
    labelRow: {
      display: "flex",
      alignItems: "center",
      gap: "1",
    },
    label: {
      textStyle: "label.md",
      color: "text.primary",
      fontWeight: "semibold",
    },
    required: {
      textStyle: "body.sm",
      fontWeight: "normal",
      color: "text.secondary",
      marginLeft: "2",
    },
    optional: {
      textStyle: "body.sm",
      fontWeight: "normal",
      color: "text.secondary",
      marginLeft: "2",
    },
    hint: {
      textStyle: "body.sm",
      color: "text.secondary",
      margin: 0,
    },
    error: {
      display: "flex",
      alignItems: "flex-start",
      gap: "1.5",
      textStyle: "body.sm",
      color: "status.danger.text",
      margin: 0,
    },
    errorText: {
      minWidth: 0,
    },
  },
});
