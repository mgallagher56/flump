import { AI_DATA_SETS } from "@flump/api-contract";
import { AI_SET_UP } from "@flump/copy/aiSetUp";
import type { AiDataTilesProps } from "./AiDataTiles";

const shared = {
  label: AI_SET_UP.data.legend,
  offered: AI_DATA_SETS,
  onChange: () => undefined,
};

export const aiDataTilesStates = {
  nothingPicked: { ...shared, picked: [] },
  somePicked: { ...shared, picked: ["accounts", "budget", "debt"] },
  saving: { ...shared, picked: ["accounts"], disabled: true },
} satisfies Record<string, AiDataTilesProps>;
