import { plusBenefitsOn } from "@flump/copy/plusBenefits";
import type { PlusCompareProps } from "./PlusCompare";

const everything = plusBenefitsOn(() => true, { country: "GB" });

export const plusCompareStates = {
  onFree: { on: everything, onGet: () => undefined },
  onPlus: { on: everything },
  someOff: {
    on: plusBenefitsOn((area) => area === "connectAi", { country: "GB" }),
    onGet: () => undefined,
  },
} satisfies Record<string, PlusCompareProps>;
