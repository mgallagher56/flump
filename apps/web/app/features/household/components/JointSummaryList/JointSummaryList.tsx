import type { HouseholdConversion, HouseholdJointSummaryItem } from "@flump/api-contract";
import { HOUSEHOLD_CURRENCY } from "@flump/copy/household";
import { ListChecks } from "@flump/icons/web";
import { Card, Money, PageSection } from "@repo/ui";
import type { FC } from "react";
import { TYPE_LABEL } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import { ConvertedFrom } from "../ConvertedFrom/ConvertedFrom";
import { HouseholdConversionNote } from "../HouseholdConversionNote/HouseholdConversionNote";
import {
  summaryAmounts,
  summaryBalance,
  summaryItem,
  summaryList,
  summaryMeta,
  summaryName,
  summaryNote,
  summaryText,
} from "./JointSummaryList.styles";

export const DUPLICATE_NOTE = "If you have both added the same account, it appears twice.";

export interface JointSummaryListProps {
  /** The shared joint accounts in the backend's order; null when they could not be read. */
  items: Array<HouseholdJointSummaryItem> | null;
  /** How converted balances were converted; null when none was. */
  conversion?: HouseholdConversion | null;
  /** There is no recent rate to convert with, so the summary could not be given. */
  ratesUnavailable?: boolean;
  /** The other person's first name, or null. */
  otherName: string | null;
}

const addedByText = (addedBy: HouseholdJointSummaryItem["addedBy"], otherName: string | null) =>
  addedBy === "you" ? "Added by you" : `Added by ${otherName ?? "the other person"}`;

/**
 * The household summary (E34 C3): read only, the joint accounts each person chose to show, each
 * with its whole balance as its owner holds it. No total and no count: an account both people
 * added shows twice, and pairing the copies waits for slice C2. Whether the other person shares is
 * never said: with nothing shown the text is the same either way (G3).
 */
export const JointSummaryList: FC<JointSummaryListProps> = ({
  items,
  conversion = null,
  ratesUnavailable = false,
  otherName,
}) => (
  <PageSection
    description="Joint accounts each of you chose to show. Read only."
    icon={ListChecks}
    id="household-joint-summary"
    title="Household summary"
    tone="neutral"
  >
    <Card grain="standard">
      {items === null ? (
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
        <p className={summaryText()} role="status">
          {ratesUnavailable
            ? HOUSEHOLD_CURRENCY.noRatesDescription
            : "We could not load the household summary. Reload the page to try again."}
        </p>
      ) : items.length === 0 ? (
        <p className={summaryText()}>
          No accounts are shown here yet. Each of you chooses whether to show the accounts you have
          marked joint.
        </p>
      ) : (
        <>
          <ul aria-label="Shared joint accounts" className={summaryList()}>
            {items.map((item, index) => (
              <li
                className={summaryItem()}
                key={`${item.addedBy}-${item.name}-${item.type}-${index}`}
              >
                <div>
                  <p className={summaryName()}>{item.name}</p>
                  <p className={summaryMeta()}>
                    {TYPE_LABEL[item.type] ?? item.type} · {addedByText(item.addedBy, otherName)}
                  </p>
                </div>
                <div className={summaryAmounts()}>
                  <Money
                    className={summaryBalance()}
                    fractionDigits={2}
                    size="sm"
                    value={item.wholeBalance}
                  />
                  <ConvertedFrom fractionDigits={2} original={item.original} />
                </div>
              </li>
            ))}
          </ul>
          <HouseholdConversionNote conversion={conversion} />
          <p className={summaryNote()}>{DUPLICATE_NOTE}</p>
        </>
      )}
    </Card>
  </PageSection>
);
