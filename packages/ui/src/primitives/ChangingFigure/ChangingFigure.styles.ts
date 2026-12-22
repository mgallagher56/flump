import { cva } from "../../../styled-system/css";

/**
 * The figure that was here, drawn over the new one while it fades out. Generated content with an
 * empty text alternative, so only the new figure is ever read out, copied or found.
 */
export const changingFigure = cva({
  base: {
    position: "relative",
    _after: {
      // Empty unless `data-was` is set.
      content: 'attr(data-was) / ""',
      position: "absolute",
      left: "0",
      top: "0",
      whiteSpace: "nowrap",
      pointerEvents: "none",
    },
  },
});
