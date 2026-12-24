import type { HouseholdOwnBudgetLine } from "@flump/api-contract";
import {
  HOUSEHOLD_ACCOUNT_SHARING,
  HOUSEHOLD_INCOME_COMPARISON,
  HOUSEHOLD_SHARING,
} from "@flump/copy/household";
import { HOUSEHOLD_BUDGET_SHARING } from "@flump/copy/householdBudget";
import { Eye } from "@flump/icons/web";
import { Card, InlineAlert, Money, PageSection, Switch } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { TYPE_LABEL } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import { HOUSEHOLD_SETTINGS_PATH } from "~/features/settings/account";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { useUkRules } from "~/hooks/useUkRules";
import type { HouseholdFailure, HouseholdShareableAccount } from "../../household";
import { BudgetLineSwitches } from "../BudgetLineSwitches/BudgetLineSwitches";
import {
  shareBalance,
  shareDivider,
  shareHeading,
  shareItem,
  shareList,
  shareMeta,
  shareNote,
  shareStack,
  shareSubItem,
} from "./WhatIShareSection.styles";

const PENSION_SEPARATE_NOTE =
  "Pensions are always individual. Shared pensions appear side by side in the household view and are never merged.";

export interface WhatIShareSectionProps {
  /** The person's own choice for sharing their C6 retirement estimate. Off by default. */
  sharesRetirementEstimate?: boolean;
  /** The person's own choice for the C6 income comparison (Child Benefit charge). Off by default. */
  sharesIncomeComparison?: boolean;
  /** The two people use different currencies, so nothing worked out from UK rules covers both. */
  currenciesDiffer?: boolean;
  /** The person's own accounts with their C4 share switch state. Null when unreadable. */
  accounts?: ReadonlyArray<HouseholdShareableAccount> | null;
  /** The person's own budget lines with their C5 share switch state. Null when unreadable. */
  budgetLines?: ReadonlyArray<HouseholdOwnBudgetLine> | null;
  /** True while a budget line's share change is being saved. */
  budgetLinePending?: boolean;
  /** True while a per-account share change is being saved. */
  accountPending?: boolean;
  /** True while a choice about past balances is being saved. Never holds up a share switch. */
  accountPastPending?: boolean;
  /** True while the retirement sharing switch is being saved. */
  retirementPending?: boolean;
  /** True while the income comparison switch is being saved. */
  incomeComparisonPending?: boolean;
  failure: HouseholdFailure | null;
  onAccountShareChange?: (accountId: string, shared: boolean) => void;
  onAccountPastChange?: (accountId: string, includesPast: boolean) => void;
  onBudgetLineShareChange?: (line: string, shared: boolean) => void;
  onRetirementShareChange?: (shares: boolean) => void;
  onIncomeComparisonChange?: (shares: boolean) => void;
}

/**
 * What I share (E34 C3 to C6): the person's own accounts (each with a share switch, off by default,
 * pensions included), their budget lines, the retirement estimate switch and the income comparison
 * switch for the Child Benefit charge (all off by default). No switch shares several accounts at
 * once: each is its own choice (owner, 22 December 2026). A shared account's balances from before it
 * was shared have a switch of their own, off at first (owner, 23 December 2026). Only the owner can share (G2); stopping
 * takes effect at once with no notice to the other person (G5).
 */
export const WhatIShareSection: FC<WhatIShareSectionProps> = ({
  sharesRetirementEstimate = false,
  sharesIncomeComparison = false,
  currenciesDiffer = false,
  accounts,
  budgetLines,
  budgetLinePending = false,
  accountPending = false,
  accountPastPending = false,
  retirementPending = false,
  incomeComparisonPending = false,
  failure,
  onAccountShareChange,
  onAccountPastChange,
  onBudgetLineShareChange,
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
  const aboveUkRules = accounts !== undefined || budgetLines !== undefined;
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
              <p className={shareNote()}>{HOUSEHOLD_BUDGET_SHARING.accountsHint}</p>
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
                      {account.shared ? (
                        <div className={shareSubItem()}>
                          <Switch
                            aria-label={HOUSEHOLD_ACCOUNT_SHARING.includePastFor(account.name)}
                            checked={account.includesPast}
                            disabled={accountPending || accountPastPending || !onAccountPastChange}
                            hint={HOUSEHOLD_ACCOUNT_SHARING.includePastHint}
                            id={`household-include-past-${account.id}`}
                            label={HOUSEHOLD_ACCOUNT_SHARING.includePast}
                            onChange={(event) =>
                              onAccountPastChange?.(account.id, event.currentTarget.checked)
                            }
                          />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {hasPension ? <p className={shareNote()}>{PENSION_SEPARATE_NOTE}</p> : null}
            </>
          )
        ) : null}

        {budgetLines === undefined ? null : (
          <div className={accounts !== undefined ? shareDivider() : undefined}>
            <BudgetLineSwitches
              lines={budgetLines}
              pending={budgetLinePending}
              onChange={onBudgetLineShareChange}
            />
          </div>
        )}

        {showRetirement ? (
          <div className={aboveUkRules ? shareDivider() : undefined}>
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
          <div className={showRetirement || aboveUkRules ? shareDivider() : undefined}>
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

        {failure ? <InlineAlert tone="danger">{failure.message}</InlineAlert> : null}
        {failure?.signInAgain ? <SignInAgainButton returnPath={HOUSEHOLD_SETTINGS_PATH} /> : null}
      </Card>
    </PageSection>
  );
};
