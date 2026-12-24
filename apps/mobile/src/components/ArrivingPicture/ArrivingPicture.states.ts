import type { ArrivingPictureProps } from "./ArrivingPicture";

export const arrivingPictureStates = {
  arriving: {
    app: "Claude",
    arriving: true,
    counts: { accounts: 5, balances: 84, budgetLines: 0, other: 0 },
  },
  allIn: {
    app: "Claude",
    arriving: false,
    counts: { accounts: 5, balances: 1120, budgetLines: 14, other: 2 },
  },
} satisfies Record<string, ArrivingPictureProps>;
