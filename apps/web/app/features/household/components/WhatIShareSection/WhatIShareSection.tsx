import { Eye } from "@flump/icons/web";
import { Card, InlineAlert, Money, PageSection, Switch } from "@repo/ui";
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

export const SHARE_RETIREMENT_LABEL = "Share my retirement estimate";

const SHARE_RETIREMENT_HINT =
  "Shows your retirement age while it is ahead, your estimated yearly income after tax and your State Pension. The other person may be able to work out roughly how old you are from your retirement age. Never your accounts or budget.";

export const SHARE_INCOME_COMPARISON_LABEL = "Compare my income for the Child Benefit charge";

const SHARE_INCOME_COMPARISON_HINT =
  "Flump tells each of you only who has the higher income, checked at most once every 30 days. The other member can tell whether your income is higher or lower than theirs. Over many months, they could narrow yours down by changing their own saved salary. No amounts are shown.";

const PENSION_SEPARATE_NOTE =
  "Pensions are always individual. Shared pensions appear side by side in the household view, never merged.";

export interface WhatIShareSectionProps {
  /** The person's own choice for the C3 joint summary. Off by default. */
  sharesJointSummary: boolean;
  /** The person's own choice for sharing their C6 retirement estimate. Off by default. */
  sharesRetirementEstimate?: boolean;
  /** The person's own choice for the C6 income comparison (Child Benefit charge). Off by default. */
  sharesIncomeComparison?: boolean;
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

        {/* Both work from UK rules (pensions, Child Benefit); saved choices are kept elsewhere. */}
        {ukRules ? (
          <>
            <div className={accounts !== undefined ? shareDivider() : undefined}>
              <Switch
                checked={sharesRetirementEstimate}
                disabled={retirementPending || !onRetirementShareChange}
                hint={SHARE_RETIREMENT_HINT}
                id="household-share-retirement-estimate"
                label={SHARE_RETIREMENT_LABEL}
                onChange={(event) => onRetirementShareChange?.(event.currentTarget.checked)}
              />
            </div>
            <div className={shareDivider()}>
              <Switch
                checked={sharesIncomeComparison}
                disabled={incomeComparisonPending || !onIncomeComparisonChange}
                hint={SHARE_INCOME_COMPARISON_HINT}
                id="household-share-income-comparison"
                label={SHARE_INCOME_COMPARISON_LABEL}
                onChange={(event) => onIncomeComparisonChange?.(event.currentTarget.checked)}
              />
            </div>
          </>
        ) : null}

        <div className={ukRules || accounts !== undefined ? shareDivider() : undefined}>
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
