import { titleBubbles } from "../OrbCluster/pageBubbles";
import type { PageTitleProps } from "./PageTitle";

/** As the header keeps a title: the bubbles end above whatever is under it. */
const kept = titleBubbles({ width: 360, side: 16, opensWithCard: false, toWords: 49 });

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const pageTitleStates = {
  plain: { title: "Settings", bubbles: kept },
  withOrbs: { title: "Accounts", orbArea: "accounts", bubbles: kept },
  onItsPage: {
    title: "Your money",
    orbArea: "home",
    bubbles: titleBubbles({ width: 360, side: 16, opensWithCard: true, toWords: 64 }),
  },
  large: { title: "Money calculators", large: true, bubbles: kept },
  longWithOrbs: { title: "Savings and retirement", orbArea: "savings", bubbles: kept },
} satisfies Record<string, PageTitleProps>;
