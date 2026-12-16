import { StatusBadge } from "@repo/ui";
import type { FC } from "react";
import { COMING_SOON } from "../../utils/openAreas";

export interface ComingSoonBadgeProps {
  className?: string;
  "data-testid"?: string;
}

/**
 * The tag beside an area that is not open to everyone yet (`isComingSoon`, owner choice 16 December
 * 2026), in the app's own words and look: a small neutral status badge, never a call to act.
 */
export const ComingSoonBadge: FC<ComingSoonBadgeProps> = ({ className, "data-testid": testId }) => (
  <StatusBadge className={className} data-testid={testId} size="sm" variant="neutral">
    {COMING_SOON}
  </StatusBadge>
);
