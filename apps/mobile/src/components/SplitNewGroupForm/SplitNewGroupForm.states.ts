import { DEFAULT_CURRENCY } from "@flump/format";
import type { SplitNewGroupFormProps } from "./SplitNewGroupForm";

const noop = () => undefined;

/** Ids in order, so what a state sends can be written down. */
const countingIds = () => {
  let n = 0;
  return () => {
    n += 1;
    return `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;
  };
};

export const splitNewGroupFormStates = {
  named: {
    currency: DEFAULT_CURRENCY,
    yourName: "Sam",
    makeId: countingIds(),
    onCreate: noop,
    onCancel: noop,
  },
  noName: {
    currency: "EUR",
    yourName: "",
    makeId: countingIds(),
    onCreate: noop,
    onCancel: noop,
  },
} satisfies Record<string, SplitNewGroupFormProps>;
