import type { SharedSplitGroupResponse } from "@flump/api-contract";
import { SAM, SHARED_LISBON } from "../../data/splitCostsTestData";
import type { SharedGroupDetailsProps } from "./SharedGroupDetails";

const noop = () => undefined;
const base = { onChoose: noop, onOpenPrivacy: noop };
const empty: SharedSplitGroupResponse = { ...SHARED_LISBON, costs: [], payments: [] };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sharedGroupDetailsStates = {
  pickAName: { ...base, group: SHARED_LISBON, me: null },
  lookingAsSam: { ...base, group: SHARED_LISBON, me: SAM },
  empty: { ...base, group: empty, me: null },
} satisfies Record<string, SharedGroupDetailsProps>;
