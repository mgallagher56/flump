import type { PageWashProps } from "./PageWash";

export const pageWashStates = {
  teal: { tint: "surface.tint.teal" },
  sky: { tint: "surface.tint.sky" },
} satisfies Record<string, PageWashProps>;
