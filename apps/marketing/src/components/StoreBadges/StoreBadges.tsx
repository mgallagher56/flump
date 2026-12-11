import { Button } from "@repo/ui";
import type { FC } from "react";
import { APP_STORES, MOBILE_APP } from "../../utils/mobileApp";
import type { AppStoreKey } from "../../utils/mobileApp";
import { waitlistHref } from "../../utils/site";
import appStoreBadge from "./app-store-badge.svg";
import googlePlayBadge from "./google-play-badge.png";
import {
  availability,
  badge,
  badgeImage,
  badgeList,
  badgeRow,
  root,
  trademarks,
} from "./StoreBadges.styles";

export interface StoreBadgesProps {
  /** Left out, the waitlist button shows; the page's close leaves it out when its hero has one. */
  waitlist?: boolean;
  "data-testid"?: string;
}

/**
 * The stores' own artwork, unchanged: Apple's black "Download on the App Store" (US-UK, from
 * developer.apple.com) and Google's "Get it on Google Play" (play.google.com/badges, trimmed to its
 * edge). Both are drawn at one height, Google's no smaller than Apple's, as both guidelines ask.
 */
const BADGE_ART: Record<AppStoreKey, { src: string; width: number; height: number }> = {
  "app-store": { src: appStoreBadge, width: 119.66, height: 40 },
  "google-play": { src: googlePlayBadge, width: 564, height: 168 },
};

/**
 * Where to get the mobile app (owner, 11 Dec 2026, "Official badges now, unlinked"): the App Store
 * and Google Play badges, Apple's first, then "Join the waitlist". The apps are not in the stores
 * yet, so the badges are pictures, not links, and the line under them says they are coming soon;
 * they become links to the listings at store release. Each picture's text names its store and says
 * "coming soon", so a screen reader hears no promise of a download.
 */
export const StoreBadges: FC<StoreBadgesProps> = ({ waitlist = true, "data-testid": testId }) => (
  <div className={root} data-testid={testId ?? "store-badges"}>
    <div className={badgeRow}>
      <ul aria-label="App stores" className={badgeList}>
        {APP_STORES.map((store) => {
          const art = BADGE_ART[store.key];
          return (
            <li className={badge} data-store={store.key} key={store.key}>
              <img
                alt={`${store.name}, coming soon`}
                className={badgeImage}
                decoding="async"
                height={art.height}
                src={art.src}
                width={art.width}
              />
            </li>
          );
        })}
      </ul>
      {waitlist && (
        <Button asChild size="lg" variant="primary">
          <a href={waitlistHref()}>Join the waitlist</a>
        </Button>
      )}
    </div>
    <p className={availability}>{MOBILE_APP.availability}</p>
    <p className={trademarks}>{MOBILE_APP.trademarks}</p>
  </div>
);
