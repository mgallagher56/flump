import { plusBenefitsOn } from "@flump/copy/plusBenefits";
import type { PlusCompareProps } from "./PlusCompare";

const everything = plusBenefitsOn(() => true, true);

export const plusCompareStates = {
  onFree: { on: everything, onGet: () => undefined },
  onPlus: { on: everything },
  someOff: { on: plusBenefitsOn((area) => area === "connectAi", true), onGet: () => undefined },
} satisfies Record<string, PlusCompareProps>;
