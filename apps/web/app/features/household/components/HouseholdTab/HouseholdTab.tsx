import { HOUSEHOLD_CURRENCY, HOUSEHOLD_LEAVE } from "@flump/copy/household";
import { Users } from "@flump/icons/web";
import { Card, InlineAlert, PageSection } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { tabStack } from "~/components/structure/sectionLayout.styles";
import { HOUSEHOLD_INTENT } from "../../household";
import type { HouseholdActionData, HouseholdFailure, HouseholdSettingsData } from "../../household";
import { InvitationLinkPanel } from "../InvitationLinkPanel/InvitationLinkPanel";
import { LeaveHouseholdSection } from "../LeaveHouseholdSection/LeaveHouseholdSection";
import { WhatIShareSection } from "../WhatIShareSection/WhatIShareSection";
import { householdCard, householdStatus } from "./HouseholdTab.styles";

export interface HouseholdTabProps {
  /** From the settings loader; the tab exists only when the backend answered GET /household. */
  data: HouseholdSettingsData;
}

const failureOf = (
  result: HouseholdActionData | undefined,
  idle: boolean,
): HouseholdFailure | null =>
  idle && result && "error" in result
    ? { message: result.error, signInAgain: result.signInAgain === true }
    : null;

/**
 * Settings, Household tab (E34 C3). In a household it opens on who the household is with and how
 * to leave, then the person's own sharing switches. Not in one, it offers a link to pass on. With
 * two currencies a notice says that shared amounts are converted. Every action is the person's own;
 * nothing here acts on the other person.
 */
export const HouseholdTab: FC<HouseholdTabProps> = ({ data }) => {
  const linkFetcher = useFetcher<HouseholdActionData>();
  const accountShareFetcher = useFetcher<HouseholdActionData>();
  const accountPastFetcher = useFetcher<HouseholdActionData>();
  const budgetLineShareFetcher = useFetcher<HouseholdActionData>();
  const retirementShareFetcher = useFetcher<HouseholdActionData>();
  const incomeComparisonFetcher = useFetcher<HouseholdActionData>();
  const leaveFetcher = useFetcher<HouseholdActionData>();
  const { household, invitation } = data.state;

  const submit = (fetcher: typeof linkFetcher, fields: Record<string, string>) =>
    fetcher.submit(fields, { method: "post" });
  const shareFetchers = {
    account: accountShareFetcher,
    past: accountPastFetcher,
    budgetLine: budgetLineShareFetcher,
    retirement: retirementShareFetcher,
    income: incomeComparisonFetcher,
  };
  // One message is shown for every switch, so it is about the switch pressed last.
  const [lastShare, setLastShare] = useState<keyof typeof shareFetchers | null>(null);
  const submitShare = (which: keyof typeof shareFetchers, fields: Record<string, string>) => {
    setLastShare(which);
    void submit(shareFetchers[which], fields);
  };

  if (household) {
    // Shows the choice being saved at once; the loader's value once it is saved.
    const pendingAccountId = accountShareFetcher.formData?.get("accountId");
    const pendingAccountShared = accountShareFetcher.formData?.get("shared");
    const pendingPastId = accountPastFetcher.formData?.get("accountId");
    const pendingPast = accountPastFetcher.formData?.get("includesPast");
    const shareableAccounts =
      data.shareableAccounts?.map((account) => ({
        ...account,
        shared: account.id === pendingAccountId ? pendingAccountShared === "true" : account.shared,
        includesPast: account.id === pendingPastId ? pendingPast === "true" : account.includesPast,
      })) ?? null;
    const pendingLine = budgetLineShareFetcher.formData?.get("line");
    const pendingLineShared = budgetLineShareFetcher.formData?.get("shared");
    const shareableBudgetLines =
      data.shareableBudgetLines?.map((line) =>
        line.line === pendingLine ? { ...line, shared: pendingLineShared === "true" } : line,
      ) ?? null;
    const retirementSharingPending = retirementShareFetcher.formData?.get("shares");
    const sharesRetirementEstimate =
      typeof retirementSharingPending === "string"
        ? retirementSharingPending === "true"
        : household.sharesRetirementEstimate;
    const incomeComparisonPending = incomeComparisonFetcher.formData?.get("shares");
    const sharesIncomeComparison =
      typeof incomeComparisonPending === "string"
        ? incomeComparisonPending === "true"
        : household.sharesIncomeComparison;
    const last = lastShare && shareFetchers[lastShare];
    const shareFailure = last && failureOf(last.data, last.state === "idle");
    return (
      <div className={tabStack()} id="settings-household-tab" data-testid="settings-household-tab">
        <PageSection icon={Users} id="household-membership" title="Your household" tone="teal">
          <Card grain="standard" className={householdCard()}>
            <p className={householdStatus()} id="household-with" data-testid="household-with">
              {HOUSEHOLD_LEAVE.withLine(household.withName)}
            </p>
            {household.currenciesDiffer ? (
              <InlineAlert
                id="household-currency-notice"
                title={HOUSEHOLD_CURRENCY.settingsTitle}
                tone="info"
              >
                {HOUSEHOLD_CURRENCY.settingsDescription(household.withName)}
              </InlineAlert>
            ) : null}
            <LeaveHouseholdSection
              error={failureOf(leaveFetcher.data, leaveFetcher.state === "idle")?.message ?? null}
              pending={leaveFetcher.state !== "idle"}
              onConfirm={() => void submit(leaveFetcher, { intent: HOUSEHOLD_INTENT.leave })}
            />
          </Card>
        </PageSection>
        <WhatIShareSection
          accountPastPending={accountPastFetcher.state !== "idle"}
          accountPending={accountShareFetcher.state !== "idle"}
          accounts={shareableAccounts}
          budgetLinePending={budgetLineShareFetcher.state !== "idle"}
          budgetLines={shareableBudgetLines}
          currenciesDiffer={household.currenciesDiffer}
          failure={shareFailure}
          incomeComparisonPending={incomeComparisonFetcher.state !== "idle"}
          retirementPending={retirementShareFetcher.state !== "idle"}
          sharesIncomeComparison={sharesIncomeComparison}
          sharesRetirementEstimate={sharesRetirementEstimate}
          onAccountPastChange={(accountId, includesPast) =>
            submitShare("past", {
              intent: HOUSEHOLD_INTENT.includePastBalances,
              accountId,
              includesPast: String(includesPast),
            })
          }
          onAccountShareChange={(accountId, shared) =>
            submitShare("account", {
              intent: HOUSEHOLD_INTENT.shareAccount,
              accountId,
              shared: String(shared),
            })
          }
          onBudgetLineShareChange={(line, shared) =>
            submitShare("budgetLine", {
              intent: HOUSEHOLD_INTENT.shareBudgetLine,
              line,
              shared: String(shared),
            })
          }
          onIncomeComparisonChange={(shares) =>
            submitShare("income", {
              intent: HOUSEHOLD_INTENT.incomeComparisonSharing,
              shares: String(shares),
            })
          }
          onRetirementShareChange={(shares) =>
            submitShare("retirement", {
              intent: HOUSEHOLD_INTENT.retirementSharing,
              shares: String(shares),
            })
          }
        />
      </div>
    );
  }

  const created =
    linkFetcher.state === "idle" &&
    linkFetcher.data &&
    "intent" in linkFetcher.data &&
    linkFetcher.data.intent === HOUSEHOLD_INTENT.createLink
      ? linkFetcher.data
      : null;
  const linkFailure = failureOf(linkFetcher.data, linkFetcher.state === "idle");
  const linkIntent = linkFetcher.formData?.get("intent");
  return (
    <div className={tabStack()} id="settings-household-tab" data-testid="settings-household-tab">
      <InvitationLinkPanel
        error={linkFailure?.message ?? null}
        expiresAt={created ? created.expiresAt : (invitation?.expiresAt ?? null)}
        link={created ? created.link : null}
        pending={
          linkFetcher.state === "idle"
            ? null
            : linkIntent === HOUSEHOLD_INTENT.cancelLink
              ? "cancel"
              : "create"
        }
        signInAgain={linkFailure?.signInAgain}
        onCancel={() => void submit(linkFetcher, { intent: HOUSEHOLD_INTENT.cancelLink })}
        onCreate={() => void submit(linkFetcher, { intent: HOUSEHOLD_INTENT.createLink })}
      />
      <p className={householdStatus()}>
        To join someone else&apos;s household, open the link they gave you.
      </p>
    </div>
  );
};
