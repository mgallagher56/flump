import {
  DELTA_PANEL_COPY,
  InfoTip,
  PROJECTION_NOTICE_TEXT,
  projectionNotice,
  projectionNoticeText,
} from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { Link } from "react-router";
import { ACCOUNTS_PATH, RENTAL_SHARE_NOTICE, SCOTTISH_BANDS_NOTE } from "../../tax-labels";
import { lead, leadRow, noteLine, notes } from "./TaxEstimateNotice.styles";

/** The one standard tax caveat (copy audit ruling 3), word for word (COPY-GUIDE 7.3). */
export const TAX_UNVERIFIED_LEAD = DELTA_PANEL_COPY.unverifiedBanner;

/** The info button's name and the popover's title. */
const TAX_ESTIMATE_NOTICE_MORE = "About this estimate";

export interface TaxEstimateNoticeProps {
  /** A Scottish taxpayer's rates note (SA-3). */
  scottish: boolean;
  /** Why unlinked rental records are counted in full (owner decision 6), when it applies. */
  shareNotice: keyof typeof RENTAL_SHARE_NOTICE | null;
}

/**
 * The Self Assessment pages' one notice (UX P4), short on the page (Marc, 20 Dec 2026, A12): the
 * words "Unverified estimate" and an info button whose popover holds the fixed caveat and the full
 * "Guidance, not advice" notice, each word for word. A Scottish taxpayer's rates note and the
 * rental share note stay in view under it, since they say how the figures were worked out.
 */
export const TaxEstimateNotice: FC<TaxEstimateNoticeProps> = ({ scottish, shareNotice }) => {
  const share = shareNotice ? RENTAL_SHARE_NOTICE[shareNotice] : null;
  return (
    <div
      aria-label={DELTA_PANEL_COPY.unverifiedBadge}
      className={projectionNotice()}
      data-notice="projection"
      data-testid="tax-estimate-notice"
      id="tax-estimate-notice"
      role="note"
    >
      <div className={cx(projectionNoticeText(), notes())}>
        <p className={leadRow()}>
          <span className={lead()}>{DELTA_PANEL_COPY.unverifiedBadge}</span>
          <InfoTip
            id="tax-estimate-notice-detail"
            label={TAX_ESTIMATE_NOTICE_MORE}
            term={TAX_ESTIMATE_NOTICE_MORE}
          >
            {TAX_UNVERIFIED_LEAD} {PROJECTION_NOTICE_TEXT}
          </InfoTip>
        </p>
        {scottish || share ? (
          <p className={noteLine()}>
            {scottish ? <span>{SCOTTISH_BANDS_NOTE}</span> : null}
            {scottish && share ? " " : null}
            {share ? (
              <span data-testid="rental-share-notice" id="rental-share-notice">
                {share.before}
                {share.link ? <Link to={ACCOUNTS_PATH}>{share.link}</Link> : null}
                {share.after}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
    </div>
  );
};
