import { Button } from "@repo/ui";
import type { FC } from "react";
import { APP_STORES, MOBILE_APP } from "../../utils/mobileApp";
import { waitlistHref } from "../../utils/site";
import {
  availability,
  badge,
  badgeLead,
  badgeList,
  badgeName,
  badgeRow,
  root,
} from "./StoreBadges.styles";

export interface StoreBadgesProps {
  /** Left out, the waitlist button shows; the page's close leaves it out when its hero has one. */
  waitlist?: boolean;
  "data-testid"?: string;
}

/**
 * Where to get the mobile app (owner, 9 Dec 2026): the App Store and Google Play as greyed badges
 * that say "Coming soon" and go nowhere, then "Join the waitlist". They are plain text, not links
 * or disabled buttons, so nothing invites a press that does nothing. Drawn here rather than with
 * the stores' own artwork, which may not be greyed or changed; the stores' badges replace these,
 * as links, at store release.
 */
export const StoreBadges: FC<StoreBadgesProps> = ({ waitlist = true, "data-testid": testId }) => (
  <div className={root} data-testid={testId ?? "store-badges"}>
    <div className={badgeRow}>
      <ul aria-label="App stores" className={badgeList}>
        {APP_STORES.map((store) => (
          <li className={badge} data-store={store.key} key={store.key}>
            <span className={badgeLead}>Coming soon to</span>
            <span className={badgeName}>{store.name}</span>
          </li>
        ))}
      </ul>
      {waitlist && (
        <Button asChild size="lg" variant="primary">
          <a href={waitlistHref()}>Join the waitlist</a>
        </Button>
      )}
    </div>
    <p className={availability}>{MOBILE_APP.availability}</p>
  </div>
);
