import { cva } from "../../../styled-system/css";

/**
 * The group spans figures in different cards, so it draws no box of its own: its children lay out
 * as if it were not there, in the page's grid or stack.
 */
export const figureWorkingGroupRecipe = cva({
  base: {
    display: "contents",
  },
});
