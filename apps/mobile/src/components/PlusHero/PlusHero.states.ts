import { plusBenefitsOn } from "@flump/copy/plusBenefits";
import type { PlusHeroProps } from "./PlusHero";

const everything = plusBenefitsOn(() => true, { country: "GB" });

export const plusHeroStates = {
  onFree: { on: everything, onGet: () => undefined },
  onPlus: { on: everything },
  noCharts: {
    on: plusBenefitsOn((area) => area === "connectAi" || area === "workLog", { country: "GB" }),
    onGet: () => undefined,
  },
} satisfies Record<string, PlusHeroProps>;
