import type { HouseholdViewAccount } from "@flump/api-contract";
import { ACCOUNTS } from "@flump/copy/accounts";
import { accountCategory } from "@flump/finance-engine";
import { CreditCard, Sprout, Wallet } from "@flump/icons/web";
import { Button, Card, EmptyState, HeroFigure, InlineAlert, Money, PageSection } from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { TYPE_LABEL } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import type { HouseholdPageViewData } from "../../household";
import { HouseholdCurrencyNotice } from "../HouseholdCurrencyNotice/HouseholdCurrencyNotice";
import { HouseholdPensionsSideBySide } from "../HouseholdPensionsSideBySide/HouseholdPensionsSideBySide";
import { DUPLICATE_NOTE } from "../JointSummaryList/JointSummaryList";
import {
  accountsViewStack,
  groupBalances,
  groupFigure,
  groupFooter,
  groupList,
  groupMeta,
  groupName,
  groupNote,
  groupRow,
  groupShare,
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

const renderAccountRows = (
  accounts: ReadonlyArray<HouseholdViewAccount>,
  otherName: string | null,
  ariaLabel: string,
) => (
  <ul aria-label={ariaLabel} className={groupList()}>
    {accounts.map((account, index) => {
      const typeLabel = TYPE_LABEL[account.type] ?? account.type;
      const ownershipPart = account.ownership === "joint" ? ", joint" : "";
      return (
        <li
          className={groupRow()}
          key={account.accountId ?? `${account.addedBy}-${account.name}-${index}`}
        >
          <div>
            <p className={groupName()}>{account.name}</p>
            <p className={groupMeta()}>
              {typeLabel}
              {ownershipPart} · {addedByLabel(account.addedBy, otherName)}
            </p>
          </div>
          <div className={groupBalances()}>
            <Money
              className={groupFigure()}
              fractionDigits={2}
              size="sm"
              value={account.wholeBalance}
            />
            {account.myShare !== null ? (
              <p className={groupShare()}>
                Your share: <Money fractionDigits={2} size="sm" value={account.myShare} />
              </p>
            ) : null}
          </div>
        </li>
      );
    })}
  </ul>
);

/**
 * Household mode on Accounts (E34 C4). Reads only `GET /household/view`. Splits shared accounts
 * into what is owned and what is owed, and displays shared pensions side by side, never merged.
 */
export const HouseholdAccountsView: FC<HouseholdAccountsViewProps> = ({ data }) => {
  if (data.currenciesDiffer) {
    return (
      <div className={accountsViewStack()} data-testid="household-accounts-view">
        <HouseholdCurrencyNotice otherName={data.withName} />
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

  const { accounts, netWorth } = data.view;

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
        subline={hasJoint ? DUPLICATE_NOTE : "From shared accounts only."}
        value={netWorth.netWorth}
      />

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
              <Card grain="standard">
                {renderAccountRows(owned, data.withName, "Shared accounts owned")}
              </Card>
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
              <Card grain="standard">
                {renderAccountRows(owed, data.withName, "Shared accounts owed")}
              </Card>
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
          <Card grain="standard">
            {renderAccountRows(children, data.withName, ACCOUNTS.childrenTitle)}
          </Card>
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
