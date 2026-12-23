import { Button } from "@repo/ui";
import { StoreBadgeList } from "@repo/ui/store-badges";
import type { FC } from "react";
import { SIGN_UP_LABEL, signUpHref } from "../../utils/site";
import { badgeGroup, badgeRow, root, signUpButton } from "./StoreBadges.styles";

export interface StoreBadgesProps {
  /** Left out, the sign-up button shows; the page's close leaves it out when its hero has one. */
  signUp?: boolean;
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
 * Where to get the mobile app (owner, 11 Dec 2026, "Official badges now, unlinked"): the App Store
 * and Google Play badges, Apple's first, then "Get started". The apps are not in the stores
 * yet, so the badges are pictures, not links, and the line under them says they are coming soon;
 * they become links to the listings at store release. Each picture's text names its store and says
 * "coming soon", so a screen reader hears no promise of a download. Wherever they show, the
 * footer carries the stores' trademark credit (`Footer`).
 */
export const StoreBadges: FC<StoreBadgesProps> = ({
  signUp = true,
  size = "full",
  align = "centre",
  "data-testid": testId,
}) => {
  const badges = <StoreBadgeList size={size} />;
  return (
    <div className={root({ size, align })} data-testid={testId ?? "store-badges"}>
      {size === "full" ? (
        <div className={badgeRow}>
          <div className={badgeGroup}>{badges}</div>
          {signUp && (
            <Button asChild className={signUpButton} size="lg" variant="primary">
              <a href={signUpHref()}>{SIGN_UP_LABEL}</a>
            </Button>
          )}
        </div>
      ) : (
        badges
      )}
    </div>
  );
};
