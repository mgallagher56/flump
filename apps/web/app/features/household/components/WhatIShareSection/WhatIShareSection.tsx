import {
  HOUSEHOLD_ACCOUNT_SHARING,
  HOUSEHOLD_INCOME_COMPARISON,
  HOUSEHOLD_SHARING,
} from "@flump/copy/household";
import { Eye } from "@flump/icons/web";
import { Card, InlineAlert, Money, PageSection, Switch } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { TYPE_LABEL } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import { useUkRules } from "~/hooks/useUkRules";
import type { HouseholdShareableAccount } from "../../household";
import {
  shareBalance,
  shareDivider,
  shareHeading,
  shareItem,
  shareList,
  shareMeta,
  shareNote,
  shareStack,
} from "./WhatIShareSection.styles";

export const SHARE_SWITCH_LABEL =
  "Show the accounts I have marked joint in the household summary: name, type and whole balance.";

const PENSION_SEPARATE_NOTE =
  "Pensions are always individual. Shared pensions appear side by side in the household view, never merged.";

export interface WhatIShareSectionProps {
  /** The person's own choice for the C3 joint summary. Off by default. */
  sharesJointSummary: boolean;
  /** The person's own choice for sharing their C6 retirement estimate. Off by default. */
  sharesRetirementEstimate?: boolean;
  /** The person's own choice for the C6 income comparison (Child Benefit charge). Off by default. */
  sharesIncomeComparison?: boolean;
  /** The two people use different currencies, so nothing worked out from UK rules covers both. */
  currenciesDiffer?: boolean;
  /** The person's own accounts with their C4 share switch state. Null when unreadable. */
  accounts?: ReadonlyArray<HouseholdShareableAccount> | null;
  pending: boolean;
  /** True while a per-account share change is being saved. */
  accountPending?: boolean;
  /** True while the retirement sharing switch is being saved. */
  retirementPending?: boolean;
  /** True while the income comparison switch is being saved. */
  incomeComparisonPending?: boolean;
  error: string | null;
  onChange: (sharesJointSummary: boolean) => void;
  onAccountShareChange?: (accountId: string, shared: boolean) => void;
  onRetirementShareChange?: (shares: boolean) => void;
  onIncomeComparisonChange?: (shares: boolean) => void;
}

/**
 * What I share (E34 C3, C4 and C6): the person's own accounts (each with a share switch, off by
 * default, pensions included), the retirement estimate switch and the income comparison switch for
 * the Child Benefit charge (both off by default), and the joint-summary switch. Only the owner can share (G2); stopping sharing takes effect at once with
 * no notice to the other person (G5).
 */
export const WhatIShareSection: FC<WhatIShareSectionProps> = ({
  sharesJointSummary,
  sharesRetirementEstimate = false,
  sharesIncomeComparison = false,
  currenciesDiffer = false,
  accounts,
  pending,
  accountPending = false,
  retirementPending = false,
  incomeComparisonPending = false,
  error,
  onChange,
  onAccountShareChange,
  onRetirementShareChange,
  onIncomeComparisonChange,
}) => {
  const ukRules = useUkRules();
  // Both work from UK rules (pensions, Child Benefit), so neither is offered outside the UK or beside
  // someone in another currency. A choice made before is kept, so a switch that was on when the page
  // opened stays, to be switched off, and stays afterwards so that focus is not lost with it.
  const bothUnderUkRules = ukRules && !currenciesDiffer;
  const [retirementWasOn] = useState(sharesRetirementEstimate);
  const [comparisonWasOn] = useState(sharesIncomeComparison);
  const showRetirement = bothUnderUkRules || sharesRetirementEstimate || retirementWasOn;
  const showComparison = bothUnderUkRules || sharesIncomeComparison || comparisonWasOn;
  const hasPension = accounts?.some((a) => a.type === "Pension") ?? false;

  return (
    <PageSection
      description="Nothing is shared until you choose it here. Nothing else of yours is shared."
      icon={Eye}
      id="household-what-i-share"
      title="What I share"
      tone="neutral"
    >
      <Card grain="standard" className={shareStack()}>
        {accounts === null ? (
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
          <p className={shareNote()} role="status">
            We could not load your accounts. Reload the page to try again.
          </p>
        ) : accounts !== undefined ? (
          accounts.length === 0 ? (
            <p className={shareNote()}>You have no accounts to share yet.</p>
          ) : (
            <>
              <p className={shareHeading()}>Your accounts</p>
              <p className={shareNote()}>{HOUSEHOLD_ACCOUNT_SHARING.pastBalances}</p>
              <ul aria-label="Accounts you can share" className={shareList()}>
                {accounts.map((account) => {
                  const typeLabel = TYPE_LABEL[account.type] ?? account.type;
                  const metaLabel =
                    account.ownership === "joint" ? `${typeLabel}, joint` : typeLabel;
                  return (
                    <li className={shareItem()} key={account.id}>
                      <Switch
                        aria-label={`Share ${account.name}`}
                        checked={account.shared}
                        disabled={accountPending || !onAccountShareChange}
                        hint={
                          <span className={shareMeta()}>
                            <span>{metaLabel}</span>
                            <span aria-hidden="true">·</span>
                            <Money
                              className={shareBalance()}
                              currency={account.currency ?? undefined}
                              fractionDigits={2}
                              size="sm"
                              value={account.balance}
                            />
                          </span>
                        }
                        id={`household-share-account-${account.id}`}
                        label={account.name}
                        onChange={(event) =>
                          onAccountShareChange?.(account.id, event.currentTarget.checked)
                        }
                      />
                    </li>
                  );
                })}
              </ul>
              {hasPension ? <p className={shareNote()}>{PENSION_SEPARATE_NOTE}</p> : null}
            </>
          )
        ) : null}

        {showRetirement ? (
          <div className={accounts !== undefined ? shareDivider() : undefined}>
            <Switch
              checked={sharesRetirementEstimate}
              disabled={retirementPending || !onRetirementShareChange}
              hint={HOUSEHOLD_SHARING.hintWeb}
              id="household-share-retirement-estimate"
              label={HOUSEHOLD_SHARING.label}
              onChange={(event) => onRetirementShareChange?.(event.currentTarget.checked)}
            />
          </div>
        ) : null}
        {showComparison ? (
          <div className={showRetirement || accounts !== undefined ? shareDivider() : undefined}>
            <Switch
              checked={sharesIncomeComparison}
              disabled={incomeComparisonPending || !onIncomeComparisonChange}
              hint={HOUSEHOLD_INCOME_COMPARISON.hintWeb}
              id="household-share-income-comparison"
              label={HOUSEHOLD_INCOME_COMPARISON.label}
              onChange={(event) => onIncomeComparisonChange?.(event.currentTarget.checked)}
            />
          </div>
        ) : null}

        <div
          className={
            showRetirement || showComparison || accounts !== undefined ? shareDivider() : undefined
          }
        >
          <Switch
            checked={sharesJointSummary}
            disabled={pending}
            id="household-share-joint-summary"
            label={SHARE_SWITCH_LABEL}
            onChange={(event) => onChange(event.currentTarget.checked)}
          />
        </div>

        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      </Card>
    </PageSection>
  );
};
