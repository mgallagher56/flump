import type { HouseholdViewAccount } from "@flump/api-contract";
import { ACCOUNTS } from "@flump/copy/accounts";
import { HOUSEHOLD_ACCOUNT_SHARING } from "@flump/copy/household";
import { accountCategory } from "@flump/finance-engine";
import { CreditCard, Sprout, Wallet } from "@flump/icons/web";
import { Button, EmptyState, HeroFigure, InlineAlert, Money, PageSection } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { AccountRows } from "~/features/accounts/components/AccountRows/AccountRows";
import type { AccountRowsItem } from "~/features/accounts/components/AccountRows/AccountRows";
import { TYPE_LABEL } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import type { HouseholdPageViewData } from "../../household";
import { ConvertedFrom } from "../ConvertedFrom/ConvertedFrom";
import { HouseholdConversionNote } from "../HouseholdConversionNote/HouseholdConversionNote";
import { HouseholdCurrencyNotice } from "../HouseholdCurrencyNotice/HouseholdCurrencyNotice";
import { HouseholdPensionsSideBySide } from "../HouseholdPensionsSideBySide/HouseholdPensionsSideBySide";
import {
  accountsViewStack,
  groupFooter,
  groupNote,
  groupsGrid,
} from "./HouseholdAccountsView.styles";

export interface HouseholdAccountsViewProps {
  data: HouseholdPageViewData;
}

const DEBT_TYPES = new Set([
  "Credit Card",
  "Loan",
  "Mortgage",
  "Overdraft",
  "Owed",
  "Student Loan",
]);

const isOwedAccount = (account: HouseholdViewAccount): boolean =>
  DEBT_TYPES.has(account.type) || account.wholeBalance < 0;

const addedByLabel = (addedBy: HouseholdViewAccount["addedBy"], otherName: string | null) =>
  addedBy === "you" ? "Added by you" : `Added by ${otherName ?? "the other person"}`;

const toRow = (
  account: HouseholdViewAccount,
  index: number,
  otherName: string | null,
): AccountRowsItem => {
  const typeLabel = TYPE_LABEL[account.type] ?? account.type;
  const ownershipPart = account.ownership === "joint" ? ", joint" : "";
  return {
    id: account.accountId ?? `${account.addedBy}-${account.name}-${index}`,
    name: account.name,
    type: account.type,
    detail: `${typeLabel}${ownershipPart} · ${addedByLabel(account.addedBy, otherName)}`,
    value: account.wholeBalance,
    fractionDigits: 2,
    valueDetail:
      account.myShare === null && account.original === null ? undefined : (
        <>
          <ConvertedFrom fractionDigits={2} original={account.original} />
          {account.myShare === null ? null : (
            <>
              Your share: <Money fractionDigits={2} size="sm" value={account.myShare} />
            </>
          )}
        </>
      ),
  };
};

/**
 * Household mode on Accounts (E34 C4). Reads only `GET /household/view`. Splits shared accounts
 * into what is owned and what is owed, and displays shared pensions side by side, never merged.
 */
export const HouseholdAccountsView: FC<HouseholdAccountsViewProps> = ({ data }) => {
  if (data.ratesUnavailable) {
    return (
      <div className={accountsViewStack()} data-testid="household-accounts-view">
        <HouseholdCurrencyNotice reason="noRates" />
      </div>
    );
  }

  if (data.view === null) {
    return (
      <div className={accountsViewStack()} data-testid="household-accounts-view">
        <InlineAlert tone="danger">
          We could not load the household accounts. Reload the page to try again.
        </InlineAlert>
      </div>
    );
  }

  const { accounts, netWorth, conversion } = data.view;

  if (accounts.length === 0) {
    return (
      <div className={accountsViewStack()} data-testid="household-accounts-view">
        <EmptyState
          action={
            <Button asChild variant="outline">
              <Link to="/app/settings?tab=household">Manage what you share</Link>
            </Button>
          }
          description="Each person chooses which accounts to share in Settings."
          title="No shared accounts yet"
        />
      </div>
    );
  }

  const pensions = accounts.filter((a) => a.type === "Pension");
  // A child's money is in nobody's net worth, so it never sits under what is owned.
  const children = accounts.filter((a) => accountCategory(a) === "childSavings");
  const nonPensions = accounts.filter((a) => a.type !== "Pension" && !children.includes(a));
  const owned = nonPensions.filter((a) => !isOwedAccount(a));
  const owed = nonPensions.filter((a) => isOwedAccount(a));
  const hasJoint = accounts.some((a) => a.ownership === "joint");

  return (
    <div className={accountsViewStack()} data-testid="household-accounts-view">
      <HeroFigure
        label="Household net worth"
        subline={
          hasJoint ? HOUSEHOLD_ACCOUNT_SHARING.sameAccountTwice : "From shared accounts only."
        }
        value={netWorth.netWorth}
      />

      <HouseholdConversionNote conversion={conversion} />

      {owned.length > 0 || owed.length > 0 ? (
        <div className={groupsGrid()}>
          {owned.length > 0 ? (
            <PageSection
              description="Shared money and property, read only."
              icon={Wallet}
              id="household-accounts-owned"
              title="What is owned"
              tone="neutral"
            >
              <AccountRows
                label="Shared accounts owned"
                opens={false}
                rows={owned.map((account, index) => toRow(account, index, data.withName))}
              />
            </PageSection>
          ) : null}

          {owed.length > 0 ? (
            <PageSection
              description="Shared borrowing, read only."
              icon={CreditCard}
              id="household-accounts-owed"
              title="What is owed"
              tone="neutral"
            >
              <AccountRows
                label="Shared accounts owed"
                opens={false}
                rows={owed.map((account, index) => toRow(account, index, data.withName))}
              />
            </PageSection>
          ) : null}
        </div>
      ) : null}

      {children.length > 0 ? (
        <PageSection
          description="Shared accounts marked as a child's money. They are not in the household net worth."
          icon={Sprout}
          id="household-accounts-children"
          title={ACCOUNTS.childrenTitle}
          tone="neutral"
        >
          <AccountRows
            label={ACCOUNTS.childrenTitle}
            opens={false}
            rows={children.map((account, index) => toRow(account, index, data.withName))}
          />
        </PageSection>
      ) : null}

      <HouseholdPensionsSideBySide otherName={data.withName} pensions={pensions} />

      <div className={groupFooter()}>
        <p className={groupNote()}>Only accounts shared in Settings appear here.</p>
        <Button asChild size="sm" variant="link">
          <Link to="/app/settings?tab=household">Manage what you share</Link>
        </Button>
      </div>
    </div>
  );
};
