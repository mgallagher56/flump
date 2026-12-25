import { plusBenefitsOn } from "@flump/copy/plusBenefits";
import type { PlusBenefitsProps } from "./PlusBenefits";

const everything = plusBenefitsOn(() => true, true);

export const plusBenefitsStates = {
  onFree: { on: everything, worksForSelf: false, onGet: () => undefined },
  worksForSelf: { on: everything, worksForSelf: true, onGet: () => undefined },
  onPlus: { on: everything, worksForSelf: false },
  outsideUk: {
    on: plusBenefitsOn((area) => area === "connectAi" || area === "workLog", false),
    worksForSelf: false,
    onGet: () => undefined,
  },
} satisfies Record<string, PlusBenefitsProps>;
