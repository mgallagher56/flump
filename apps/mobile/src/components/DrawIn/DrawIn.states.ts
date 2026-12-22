import type { DrawInProps } from "./DrawIn";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const drawInStates = {
  line: { once: "sample-line", from: "left", children: null },
  bars: { once: "sample-bars", from: "bottom", children: null },
} satisfies Record<string, DrawInProps>;
