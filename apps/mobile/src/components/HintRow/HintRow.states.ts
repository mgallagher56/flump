import { AI_SET_UP } from "@flump/copy/aiSetUp";
import type { HintRowProps } from "./HintRow";

export const hintRowStates = {
  goesSomewhere: {
    title: AI_SET_UP.app.none,
    line: AI_SET_UP.app.noneLine,
    tint: "teal",
    onPress: () => undefined,
  },
  withStamp: {
    title: AI_SET_UP.connect.computerTitle,
    line: AI_SET_UP.connect.computerLine,
    tint: "sky",
    tile: { name: "laptop", tone: "sky" },
  },
} satisfies Record<string, HintRowProps>;
