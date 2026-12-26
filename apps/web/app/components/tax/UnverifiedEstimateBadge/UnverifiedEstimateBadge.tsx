import { Info } from "@flump/icons/web";
import { DELTA_PANEL_COPY, Icon, Popover, StatusBadge } from "@repo/ui";
import type { FC } from "react";
import { badgeButton, noticeText } from "./UnverifiedEstimateBadge.styles";

export interface UnverifiedEstimateBadgeProps {
  /** Prefix for the ids: `<id>-badge` on the button, `<id>-notice` on the popover body. */
  id: string;
  /** Marks the badge as an aside to a card's figure, so the card keeps its own ink (WidgetCard). */
  figureAside?: boolean;
}

/**
 * The standard "Unverified estimate" badge for a tax figure (R6, E17 D4-B). The badge is a button
 * that opens the full fixed sentence, word for word (COPY-GUIDE 7.3), in a small popover (Marc,
 * 20 Dec 2026, H3 and A12). Used by the Home tax card and the Self Assessment pages' notice, so
 * both read and behave the same.
 */
export const UnverifiedEstimateBadge: FC<UnverifiedEstimateBadgeProps> = ({
  id,
  figureAside = false,
}) => (
  <Popover
    aria-label={DELTA_PANEL_COPY.unverifiedBadge}
    id={`${id}-notice`}
    size="sm"
    trigger={
      <button
        className={badgeButton()}
        data-figure-aside={figureAside ? "" : undefined}
        data-testid={`${id}-badge`}
        id={`${id}-badge`}
        type="button"
      >
        <StatusBadge icon={<Icon icon={Info} size="sm" />} size="sm" variant="neutral">
          {DELTA_PANEL_COPY.unverifiedBadge}
        </StatusBadge>
      </button>
    }
  >
    <p className={noticeText()}>{DELTA_PANEL_COPY.unverifiedBanner}</p>
  </Popover>
);
