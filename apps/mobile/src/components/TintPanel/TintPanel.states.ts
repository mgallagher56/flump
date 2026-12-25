import type { TintPanelProps } from "./TintPanel";

export const tintPanelStates = {
  teal: { tint: "teal", children: null },
  sage: { tint: "sage", children: null },
  sky: { tint: "sky", children: null },
} satisfies Record<string, TintPanelProps>;
