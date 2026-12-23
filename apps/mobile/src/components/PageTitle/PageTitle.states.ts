import { titleBubbles } from "../OrbCluster/pageBubbles";
import type { PageTitleProps } from "./PageTitle";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const pageTitleStates = {
  plain: { title: "Settings" },
  withOrbs: { title: "Accounts", orbArea: "accounts" },
  onItsPage: {
    title: "Your money",
    orbArea: "home",
    bubbles: titleBubbles({ width: 360, side: 16, opensWithCard: true, toWords: 64 }),
  },
  large: { title: "Money calculators", large: true },
  longWithOrbs: { title: "Savings and retirement", orbArea: "savings" },
} satisfies Record<string, PageTitleProps>;
