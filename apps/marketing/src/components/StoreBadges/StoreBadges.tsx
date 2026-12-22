import { Button } from "@repo/ui";
import type { FC } from "react";
import { APP_STORES, MOBILE_APP } from "../../utils/mobileApp";
import type { AppStoreKey } from "../../utils/mobileApp";
import { WAITLIST_LABEL, waitlistHref } from "../../utils/site";
import appStoreBadge from "./app-store-badge.svg";
import googlePlayBadge from "./google-play-badge.png";
import {
  availability,
  badge,
  badgeGroup,
  badgeImage,
  badgeList,
  badgeRow,
  root,
  waitlistButton,
} from "./StoreBadges.styles";

export interface StoreBadgesProps {
  /** Left out, the waitlist button shows; the page's close leaves it out when its hero has one. */
  waitlist?: boolean;
  /**
   * `compact` is the small row for the home hero and the phone menu (owner feedback, 20 Dec 2026:
   * people should see the stores first): 40px badges, Apple's onscreen minimum, and no button.
   */
  size?: "full" | "compact";
  /** A compact row centres on phones; `start` keeps it under left-aligned copy (a page hero). */
  align?: "centre" | "start";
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
 * "coming soon", so a screen reader hears no promise of a download. Wherever they show, the
 * footer carries the stores' trademark credit (`Footer`).
 */
export const StoreBadges: FC<StoreBadgesProps> = ({
  waitlist = true,
  size = "full",
  align = "centre",
  "data-testid": testId,
}) => {
  const badges = (
    <>
      <ul aria-label="App stores" className={badgeList}>
        {APP_STORES.map((store) => {
          const art = BADGE_ART[store.key];
          return (
            <li className={badge} data-store={store.key} key={store.key}>
              <img
                alt={`${store.name}, coming soon`}
                className={badgeImage({ size })}
                decoding="async"
                height={art.height}
                src={art.src}
                width={art.width}
              />
            </li>
          );
        })}
      </ul>
      {/* The stores' trademark credit is in the footer's small print on every page (owner, 20 Dec
          2026), the credit area both stores' badge rules name. */}
      <p className={availability}>{MOBILE_APP.availability}</p>
    </>
  );
  return (
    <div className={root({ size, align })} data-testid={testId ?? "store-badges"}>
      {size === "full" ? (
        <div className={badgeRow}>
          <div className={badgeGroup}>{badges}</div>
          {waitlist && (
            <Button asChild className={waitlistButton} size="lg" variant="primary">
              <a href={waitlistHref()}>{WAITLIST_LABEL}</a>
            </Button>
          )}
        </div>
      ) : (
        badges
      )}
    </div>
  );
};
