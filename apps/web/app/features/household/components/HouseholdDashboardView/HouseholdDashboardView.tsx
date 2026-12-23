import type { HouseholdViewAccount } from "@flump/api-contract";
import { ACCOUNT } from "@flump/copy/accounts";
import { HOUSEHOLD_ACCOUNT_SHARING } from "@flump/copy/household";
import { accountCategory } from "@flump/finance-engine";
import { Users } from "@flump/icons/web";
import {
  Button,
  Card,
  EmptyState,
  HeroFigure,
  InlineAlert,
  KpiCard,
  KpiStrip,
  Money,
  PageSection,
} from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { TYPE_LABEL } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import type { HouseholdPageViewData } from "../../household";
import { ConvertedFrom } from "../ConvertedFrom/ConvertedFrom";
import { HouseholdConversionNote } from "../HouseholdConversionNote/HouseholdConversionNote";
import { HouseholdCurrencyNotice } from "../HouseholdCurrencyNotice/HouseholdCurrencyNotice";
import { HouseholdPensionsSideBySide } from "../HouseholdPensionsSideBySide/HouseholdPensionsSideBySide";
import {
  accountBalances,
  accountFigure,
  accountInfo,
  accountList,
  accountMeta,
  accountName,
  accountRow,
  accountShare,
  householdFooter,
  householdNote,
  householdViewStack,
} from "./HouseholdDashboardView.styles";

export interface HouseholdDashboardViewProps {
  data: HouseholdPageViewData;
}

const addedByLabel = (addedBy: HouseholdViewAccount["addedBy"], otherName: string | null) =>
  addedBy === "you" ? "Added by you" : `Added by ${otherName ?? "the other person"}`;

/**
 * Household mode on Dashboard (E34 C4). Reads only `GET /household/view`. Never hints at unshared
 * items (G3), offers no view of the other person alone, and shows pensions side by side, never
 * merged.
 */
export const HouseholdDashboardView: FC<HouseholdDashboardViewProps> = ({ data }) => {
  if (data.ratesUnavailable) {
    return (
      <div className={householdViewStack()} data-testid="household-dashboard-view">
        <HouseholdCurrencyNotice reason="noRates" />
      </div>
    );
  }

  if (data.view === null) {
    return (
      <div className={householdViewStack()} data-testid="household-dashboard-view">
        <InlineAlert tone="danger">
          We could not load the household view. Reload the page to try again.
        </InlineAlert>
      </div>
    );
  }

  const { accounts, netWorth, conversion } = data.view;

  if (accounts.length === 0) {
    return (
      <div className={householdViewStack()} data-testid="household-dashboard-view">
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

  const nonPensions = accounts.filter((a) => a.type !== "Pension");
  const pensions = accounts.filter((a) => a.type === "Pension");
  const hasJoint = accounts.some((a) => a.ownership === "joint");

  return (
    <div className={householdViewStack()} data-testid="household-dashboard-view">
      <HeroFigure
        label="Household net worth"
        subline={
          hasJoint ? HOUSEHOLD_ACCOUNT_SHARING.sameAccountTwice : "From shared accounts only."
        }
        value={netWorth.netWorth}
      />

      <KpiStrip columns={2}>
        <KpiCard
          label="What is owned"
          value={<Money fractionDigits={0} value={netWorth.totalAssets} />}
        />
        <KpiCard
          label="What is owed"
          value={<Money fractionDigits={0} value={netWorth.totalLiabilities} />}
        />
      </KpiStrip>

      <HouseholdConversionNote conversion={conversion} />

      {nonPensions.length > 0 ? (
        <PageSection
          description="Accounts each person chose to share. Read only."
          icon={Users}
          id="household-dashboard-accounts"
          title="Shared accounts"
          tone="neutral"
        >
          <Card grain="standard">
            <ul aria-label="Shared household accounts" className={accountList()}>
              {nonPensions.map((account, index) => {
                const typeLabel = TYPE_LABEL[account.type] ?? account.type;
                const ownershipPart = account.ownership === "joint" ? ", joint" : "";
                const childPart =
                  accountCategory(account) === "childSavings"
                    ? `, ${ACCOUNT.childMoneyShared}`
                    : "";
                return (
                  <li
                    className={accountRow()}
                    key={account.accountId ?? `${account.addedBy}-${account.name}-${index}`}
                  >
                    <div className={accountInfo()}>
                      <p className={accountName()}>{account.name}</p>
                      <p className={accountMeta()}>
                        {typeLabel}
                        {ownershipPart}
                        {childPart} · {addedByLabel(account.addedBy, data.withName)}
                      </p>
                    </div>
                    <div className={accountBalances()}>
                      <Money
                        className={accountFigure()}
                        fractionDigits={0}
                        size="sm"
                        value={account.wholeBalance}
                      />
                      <ConvertedFrom fractionDigits={0} original={account.original} />
                      {account.myShare !== null ? (
                        <p className={accountShare()}>
                          Your share: <Money fractionDigits={0} size="sm" value={account.myShare} />
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </PageSection>
      ) : null}

      <HouseholdPensionsSideBySide otherName={data.withName} pensions={pensions} />

      <div className={householdFooter()}>
        <p className={householdNote()}>Only accounts shared in Settings appear here.</p>
        <Button asChild size="sm" variant="link">
          <Link to="/app/settings?tab=household">Manage what you share</Link>
        </Button>
      </div>
    </div>
  );
};
