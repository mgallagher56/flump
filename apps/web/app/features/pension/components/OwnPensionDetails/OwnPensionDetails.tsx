import {
  DETAILS,
  NOT_SET,
  OWN_PENSION,
  ownPercentLeftOut,
  salaryYearly,
} from "@flump/copy/pension";
import { ClipboardList } from "@flump/icons/web";
import { PageSection } from "@repo/ui";
import type { PageAction } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";

import {
  detailsRoot,
  factList,
  factRow,
  factsBlock,
  factsHeader,
  factsTitle,
  factValue,
  mutedNote,
} from "../PensionDetails/PensionDetails.styles";
import { promptLink } from "../PensionSummary/PensionSummary.styles";

export interface OwnPensionDetailsProps {
  /** The saved income, or null when none is saved: it reads "Not set". */
  income: number | null;
  /** A rate saved in the profile, which this page leaves out and says so. */
  savedPercent: number;
  /** The pots list. */
  children?: ReactNode;
  pageActions?: ReadonlyArray<PageAction>;
}

/**
 * "Your pots" for a self-employed person: the pots, then their income. There is no employer, rate
 * or method to ask for, so nothing is edited here: the income is Profile's and each pot has its own
 * page.
 */
export const OwnPensionDetails: FC<OwnPensionDetailsProps> = ({
  income,
  savedPercent,
  children,
  pageActions,
}) => (
  <PageSection
    description={OWN_PENSION.description}
    domain="pension"
    headingId="pension-details-title"
    icon={ClipboardList}
    id="pension-details"
    pageActions={pageActions}
    title={DETAILS.title}
  >
    <div className={detailsRoot()}>
      {children}
      <section aria-labelledby="pension-facts-title" className={factsBlock()}>
        <div className={factsHeader()}>
          <h3 className={factsTitle()} id="pension-facts-title">
            {OWN_PENSION.facts}
          </h3>
          <Link className={promptLink} to="/app/profile#settings-age-and-pay">
            {OWN_PENSION.editIncome}
          </Link>
        </div>
        <dl className={factList()}>
          <div className={factRow()}>
            <dt>{OWN_PENSION.income}</dt>
            <dd className={factValue({ unset: income === null })}>
              {income === null ? NOT_SET : salaryYearly(income)}
            </dd>
          </div>
        </dl>
        {savedPercent > 0 ? <p className={mutedNote()}>{ownPercentLeftOut(savedPercent)}</p> : null}
        <p className={mutedNote()}>
          {OWN_PENSION.recordPayments}{" "}
          <Link className={promptLink} to="/app/self-assessment">
            {OWN_PENSION.openSelfAssessment}
          </Link>
        </p>
      </section>
    </div>
  </PageSection>
);
