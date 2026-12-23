import { APP_STORES, STORE_AVAILABILITY } from "@flump/copy/appStores";
import type { AppStoreKey } from "@flump/copy/appStores";
import type { FC } from "react";
import appStoreBadge from "./app-store-badge.svg";
import googlePlayBadge from "./google-play-badge.png";
import { availability, badge, badgeImage, badgeList } from "./StoreBadgeList.styles";

export interface StoreBadgeListProps {
  /** `compact` is the small row: 40px badges, Apple's onscreen minimum. */
  size?: "full" | "compact";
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
 * The App Store and Google Play badges, with the line that says they are coming soon. The apps are
 * not in the stores yet, so the badges are pictures, not links (owner, 11 Dec 2026), and each
 * picture's text says "coming soon", so a screen reader hears no promise of a download. A page that
 * shows them carries the stores' trademark credit in its footer (`STORE_TRADEMARKS`).
 */
export const StoreBadgeList: FC<StoreBadgeListProps> = ({ size = "full" }) => (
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
    <p className={availability}>{STORE_AVAILABILITY}</p>
  </>
);
