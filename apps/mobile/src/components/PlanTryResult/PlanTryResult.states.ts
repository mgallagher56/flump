import type { PlanTryResultProps } from "./PlanTryResult";

export const planTryResultStates = {
  leftOver: {
    words: [
      "With this change, £7,550 is left over in the next 12 months. That is £200 more than your figures.",
    ],
  },
  setAside: {
    words: [
      "With this change, £3,200 is set aside by the end of December 2027. That is £1,000 more than your figures.",
      "With this change, £6,350 is left over in the next 12 months. That is £1,000 less than your figures.",
    ],
  },
} satisfies Record<string, PlanTryResultProps>;
