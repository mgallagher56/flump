import { rentalShareWords } from "@flump/copy/selfAssessment";
import type { RENTAL_SHARE_NOTICE } from "@flump/copy/selfAssessment";
import { ProjectionNotice } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { UnverifiedEstimateBadge } from "~/components/tax/UnverifiedEstimateBadge/UnverifiedEstimateBadge";
import { ACCOUNTS_PATH, SCOTTISH_BANDS_NOTE } from "../../tax-labels";
import { badgeSlot } from "./TaxEstimateNotice.styles";

export interface TaxEstimateNoticeProps {
  /** A Scottish taxpayer's rates note (SA-3). */
  scottish: boolean;
  /** Why unlinked rental records are counted in full (owner decision 6), when it applies. */
  shareNotice: keyof typeof RENTAL_SHARE_NOTICE | null;
  /** The tax years it is about, when they are not the year the page shows. */
  shareYears?: ReadonlyArray<string>;
}

/**
 * The Self Assessment pages' one notice (UX P4): the standard `ProjectionNotice` (R6), with
 * "Guidance, not advice." and its "About these estimates" toggle always visible (owner, 19 Dec
 * 2026). Its lead is the "Unverified estimate" badge, which opens the fixed tax sentence in a
 * popover (Marc, 20 Dec 2026, A12), as the Home tax card does (H3). A Scottish taxpayer's rates
 * note and the rental share note follow the badge in full, since they say how the figures were
 * worked out.
 */
export const TaxEstimateNotice: FC<TaxEstimateNoticeProps> = ({
  scottish,
  shareNotice,
  shareYears,
}) => {
  const share = shareNotice ? rentalShareWords(shareNotice, shareYears) : null;
  return (
    <ProjectionNotice
      icon={false}
      lead={
        <>
          <span className={badgeSlot()}>
            <UnverifiedEstimateBadge id="tax-estimate-unverified" />
          </span>
          {scottish ? <span> {SCOTTISH_BANDS_NOTE}</span> : null}
          {share ? " " : null}
          {share ? (
            <span data-testid="rental-share-notice" id="rental-share-notice">
              {share.before}
              {share.link ? <Link to={ACCOUNTS_PATH}>{share.link}</Link> : null}
              {share.after}
            </span>
          ) : null}
        </>
      }
    />
  );
};
