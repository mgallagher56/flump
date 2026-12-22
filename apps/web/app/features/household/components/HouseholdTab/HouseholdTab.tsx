import { HOUSEHOLD_CURRENCY } from "@flump/copy/household";
import { Users } from "@flump/icons/web";
import { Card, InlineAlert, PageSection } from "@repo/ui";
import type { FC } from "react";
import { useFetcher } from "react-router";
import { HOUSEHOLD_INTENT } from "../../household";
import type { HouseholdActionData, HouseholdSettingsData } from "../../household";
import { InvitationLinkPanel } from "../InvitationLinkPanel/InvitationLinkPanel";
import { JointSummaryList } from "../JointSummaryList/JointSummaryList";
import { LeaveHouseholdSection } from "../LeaveHouseholdSection/LeaveHouseholdSection";
import { SharingHelpLine } from "../SharingHelpLine/SharingHelpLine";
import { WhatIShareSection } from "../WhatIShareSection/WhatIShareSection";
import { householdCard, householdStatus, householdTabStack } from "./HouseholdTab.styles";

export interface HouseholdTabProps {
  /** From the settings loader; the tab exists only when the backend answered GET /household. */
  data: HouseholdSettingsData;
}

const errorOf = (result: HouseholdActionData | undefined, idle: boolean): string | null =>
  idle && result && "error" in result ? result.error : null;

/**
 * Settings, Household tab (E34 C3). In a household it opens on who the household is with and how
 * to leave, then the person's one sharing switch and the read-only summary. Not in one, it offers
 * a link to pass on. With two currencies nothing shared is shown, so a notice takes the place of the
 * sharing switches and the summary. Every action is the person's own; nothing here acts on the other person.
 */
export const HouseholdTab: FC<HouseholdTabProps> = ({ data }) => {
  const linkFetcher = useFetcher<HouseholdActionData>();
  const shareFetcher = useFetcher<HouseholdActionData>();
  const accountShareFetcher = useFetcher<HouseholdActionData>();
  const retirementShareFetcher = useFetcher<HouseholdActionData>();
  const incomeComparisonFetcher = useFetcher<HouseholdActionData>();
  const leaveFetcher = useFetcher<HouseholdActionData>();
  const { household, invitation } = data.state;

  const submit = (fetcher: typeof linkFetcher, fields: Record<string, string>) =>
    fetcher.submit(fields, { method: "post" });

  if (household) {
    // Shows the choice being saved at once; the loader's value once it is saved.
    const sharingPending = shareFetcher.formData?.get("sharesJointSummary");
    const sharesJointSummary =
      typeof sharingPending === "string" ? sharingPending === "true" : household.sharesJointSummary;
    const pendingAccountId = accountShareFetcher.formData?.get("accountId");
    const pendingAccountShared = accountShareFetcher.formData?.get("shared");
    const shareableAccounts = data.shareableAccounts
      ? data.shareableAccounts.map((account) =>
          typeof pendingAccountId === "string" &&
          pendingAccountId === account.id &&
          typeof pendingAccountShared === "string"
            ? { ...account, shared: pendingAccountShared === "true" }
            : account,
        )
      : data.shareableAccounts;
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
    const shareError =
      errorOf(accountShareFetcher.data, accountShareFetcher.state === "idle") ??
      errorOf(retirementShareFetcher.data, retirementShareFetcher.state === "idle") ??
      errorOf(incomeComparisonFetcher.data, incomeComparisonFetcher.state === "idle") ??
      errorOf(shareFetcher.data, shareFetcher.state === "idle");
    return (
      <div
        className={householdTabStack()}
        id="settings-household-tab"
        data-testid="settings-household-tab"
      >
        <PageSection icon={Users} id="household-membership" title="Your household" tone="neutral">
          <Card grain="standard" className={householdCard()}>
            <p className={householdStatus()} id="household-with" data-testid="household-with">
              {household.withName
                ? `You share a household with ${household.withName}.`
                : "You share a household with the other person."}
            </p>
            {household.currenciesDiffer ? (
              <InlineAlert
                id="household-currency-notice"
                title={HOUSEHOLD_CURRENCY.mixedTitle}
                tone="info"
              >
                {HOUSEHOLD_CURRENCY.mixedDescription(household.withName)}
              </InlineAlert>
            ) : null}
            <LeaveHouseholdSection
              error={errorOf(leaveFetcher.data, leaveFetcher.state === "idle")}
              pending={leaveFetcher.state !== "idle"}
              onConfirm={() => void submit(leaveFetcher, { intent: HOUSEHOLD_INTENT.leave })}
            />
          </Card>
        </PageSection>
        {household.currenciesDiffer ? null : (
          <>
            <WhatIShareSection
              accountPending={accountShareFetcher.state !== "idle"}
              accounts={shareableAccounts}
              error={shareError}
              incomeComparisonPending={incomeComparisonFetcher.state !== "idle"}
              pending={shareFetcher.state !== "idle"}
              retirementPending={retirementShareFetcher.state !== "idle"}
              sharesJointSummary={sharesJointSummary}
              sharesIncomeComparison={sharesIncomeComparison}
              sharesRetirementEstimate={sharesRetirementEstimate}
              onAccountShareChange={(accountId, shared) =>
                void submit(accountShareFetcher, {
                  intent: HOUSEHOLD_INTENT.shareAccount,
                  accountId,
                  shared: String(shared),
                })
              }
              onChange={(next) =>
                void submit(shareFetcher, {
                  intent: HOUSEHOLD_INTENT.sharing,
                  sharesJointSummary: String(next),
                })
              }
              onIncomeComparisonChange={(shares) =>
                void submit(incomeComparisonFetcher, {
                  intent: HOUSEHOLD_INTENT.incomeComparisonSharing,
                  shares: String(shares),
                })
              }
              onRetirementShareChange={(shares) =>
                void submit(retirementShareFetcher, {
                  intent: HOUSEHOLD_INTENT.retirementSharing,
                  shares: String(shares),
                })
              }
            />
            <JointSummaryList items={data.jointSummary} otherName={household.withName} />
          </>
        )}
        <SharingHelpLine />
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
  const linkIntent = linkFetcher.formData?.get("intent");
  return (
    <div
      className={householdTabStack()}
      id="settings-household-tab"
      data-testid="settings-household-tab"
    >
      <InvitationLinkPanel
        error={errorOf(linkFetcher.data, linkFetcher.state === "idle")}
        expiresAt={created ? created.expiresAt : (invitation?.expiresAt ?? null)}
        link={created ? created.link : null}
        pending={
          linkFetcher.state === "idle"
            ? null
            : linkIntent === HOUSEHOLD_INTENT.cancelLink
              ? "cancel"
              : "create"
        }
        onCancel={() => void submit(linkFetcher, { intent: HOUSEHOLD_INTENT.cancelLink })}
        onCreate={() => void submit(linkFetcher, { intent: HOUSEHOLD_INTENT.createLink })}
      />
      <p className={householdStatus()}>
        To join someone else&apos;s household, open the link they gave you.
      </p>
      <SharingHelpLine />
    </div>
  );
};
