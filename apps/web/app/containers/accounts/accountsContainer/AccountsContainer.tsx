import type { RawAccountDetail } from "@flump/finance-engine";
import { DEFAULT_NET_WORTH_BASIS, propertyPrefillFor } from "@flump/finance-engine";
import type { MortgageLike } from "@flump/finance-engine";
import { Plus } from "@flump/icons/web";
import { Button, EmptyState, PageBody, PageHeader } from "@repo/ui";
import type { PageAction } from "@repo/ui";
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useLoaderData, useSearchParams } from "react-router";
import AddEditAccountsDialogBtn from "~/components/dialogs/addEditAccountsDialog/AddEditAccountsDialog";
import {
  ADD_ACCOUNT_ROUTE,
  CHECK_IN_ROUTE,
  QUICK_ACTIONS_BUTTON_ID,
} from "~/components/navigation/quickActions";
import { buildAccountRows } from "~/features/accounts/accountRows";
import { AccountsGroupList } from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import { HouseholdAccountsView } from "~/features/household/components/HouseholdAccountsView/HouseholdAccountsView";
import { HouseholdViewSwitch } from "~/features/household/components/HouseholdViewSwitch/HouseholdViewSwitch";
import type { HouseholdViewMode } from "~/features/household/household";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import {
  CheckInSheet,
  firstShownElement,
} from "~/features/snapshot/components/CheckInSheet/CheckInSheet";
import { londonMonth } from "~/features/snapshot/snapshotModel";
import { useSaveSnapshot } from "~/features/snapshot/useSaveSnapshot";
import { useSavedProfile } from "~/hooks/useUserProfile";
import type { loader } from "~/routes/app.accounts._index";
import { offersBuyToLet } from "~/utils/buyToLetOffers";
import { emptyWrap } from "./AccountsContainer.styles";

const ADD_HREF = ADD_ACCOUNT_ROUTE;
const CHECK_IN_HREF = CHECK_IN_ROUTE;
/** The empty list's words, also pinned by the mobile app's copy parity test (E12 S6). */
export const ACCOUNTS_EMPTY = {
  title: "No accounts yet",
  description: "Add a current account, savings or pension and your totals will appear here.",
} as const;

// Opened from "?checkIn=1", the check-in returns focus to the "Start monthly check-in" shown from
// md, or on a phone to the quick actions button whose menu opened it.
const RETURN_FOCUS_TO = firstShownElement(["accounts-open-check-in", QUICK_ACTIONS_BUTTON_ID]);

/**
 * The accounts list (E16 PR 5): the h1, then net worth once with the page's main action at the
 * end of its links row (button placement option B), then what you own and what you owe. No
 * summary strip: the list is the summary.
 */
const AccountsContainer: FC = () => {
  const { t } = useTranslation();
  const {
    accounts = [],
    accountDetails = [],
    userProfile = null,
    netWorth = null,
    netWorthTrend = null,
    latestCheckInMonth = null,
    householdView = null,
  } = useLoaderData<typeof loader>();
  const [viewMode, setViewMode] = useState<HouseholdViewMode>("me");
  const { partnerMode, enabledPages, country } = useSavedProfile();
  // Before hydration the buttons are plain links (#701): "?add=1" and "?checkIn=1" open the add
  // dialog or the check-in on arrival, then the parameter is removed so a reload does not reopen.
  const [params, setParams] = useSearchParams();
  const addParam = params.get("add");
  const arrivedToAdd = addParam === "1" || addParam === "property";
  const [addPropertyMode, setAddPropertyMode] = useState(addParam === "property");
  const [openRequestKey, setOpenRequestKey] = useState(0);
  const [checkInOpen, setCheckInOpen] = useState(params.get("checkIn") === "1");
  // Each arrival, and each time a link is followed again while the page is open (the phone quick
  // actions menu, the empty state included), opens its flow: a new open request, not a first
  // render's initial state.
  useEffect(() => {
    const add = params.get("add");
    if (add === "1" || add === "property") {
      setAddPropertyMode(add === "property");
      setOpenRequestKey((k) => k + 1);
    }
    if (params.get("checkIn") === "1") {
      setCheckInOpen(true);
    }
    if (params.has("add") || params.has("checkIn")) {
      const next = new URLSearchParams(params);
      next.delete("add");
      next.delete("checkIn");
      setParams(next, { replace: true, preventScrollReset: true });
    }
  }, [params, setParams]);
  const requestAdd = () => {
    setAddPropertyMode(false);
    setOpenRequestKey((k) => k + 1);
  };
  // The page's main action, decided here once: Add account, with the check-in beside it from md.
  // A phone shows neither in the page: the quick actions menu lists both under "On this page".
  const pageActions: Array<PageAction> = [
    {
      id: "accounts-open-check-in",
      label: "Start monthly check-in",
      variant: "outline",
      href: CHECK_IN_HREF,
      onSelect: () => setCheckInOpen(true),
      quickAction: "checkIn",
    },
    {
      id: "add-account-link",
      label: t("addAccount"),
      icon: Plus,
      href: ADD_HREF,
      onSelect: requestAdd,
      quickAction: "addAccount",
    },
  ];
  const saveSnapshot = useSaveSnapshot(accountDetails);

  // Net worth and its parts come from the one financial picture the shared loader built (E23,
  // audit slice 3), so the seeded "Home (your estimate)" Property account (D3) counts here exactly
  // as on the Dashboard, under the user's net worth choices. Nothing is rebuilt on the page. The
  // loader requires sign-in, so net worth is there whenever accounts are.

  const rows = useMemo(
    () => buildAccountRows(accounts as Array<never>, accountDetails as Array<never>),
    [accounts, accountDetails],
  );

  const hasAccounts = accounts.length > 0;
  const propertyPrefill = useMemo(
    () => propertyPrefillFor(accounts as Array<MortgageLike>),
    [accounts],
  );
  const addDialogProps = addPropertyMode
    ? {
        initialName: propertyPrefill.name,
        initialType: "Property",
        initialSubtype: propertyPrefill.subtype,
        initialOwnership: propertyPrefill.ownership,
        initialSharePercent: propertyPrefill.sharePercent,
        linkMortgage: propertyPrefill.linkMortgage,
      }
    : {};

  return (
    <PageBody>
      <PageHeader
        titleAside={<PageHelp page="accounts" />}
        pageActions={viewMode === "me" && hasAccounts && netWorth ? pageActions : undefined}
        description="Everything you own and owe, in one place."
        // The page icon, empty or filled in; the empty state below has none, so one is in view.
        illustration="empty-accounts"
        title="Your accounts"
      />

      {householdView ? <HouseholdViewSwitch value={viewMode} onChange={setViewMode} /> : null}

      {householdView && viewMode === "household" ? (
        <HouseholdAccountsView data={householdView} />
      ) : hasAccounts && netWorth ? (
        <AccountsGroupList
          leftOut={netWorth.leftOut}
          netWorth={netWorth.netWorth}
          netWorthTrend={netWorthTrend}
          pageActions={pageActions}
          profileHomeValue={
            (userProfile as { homeValue?: number | string | null } | null)?.homeValue != null
              ? Number((userProfile as { homeValue?: number | string | null }).homeValue)
              : null
          }
          rows={rows}
          totalOwe={netWorth.totalLiabilities}
          totalOwn={netWorth.totalAssets}
          workings={netWorth.workings}
        />
      ) : (
        <div className={emptyWrap()}>
          <EmptyState
            action={
              // A real link, so a click before hydration still reaches the add flow (#701).
              <Button asChild size="md" variant="primary">
                <a
                  data-testid="add-account-link"
                  href={ADD_HREF}
                  id="add-account-link"
                  onClick={(event) => {
                    event.preventDefault();
                    requestAdd();
                  }}
                >
                  {t("addAccount")}
                </a>
              </Button>
            }
            description={ACCOUNTS_EMPTY.description}
            headingLevel="h2"
            title={ACCOUNTS_EMPTY.title}
          />
        </div>
      )}
      {/*
        One add dialog and one check-in for the page, outside the empty and filled branches, so a
        link followed in either state opens them and adding the first account does not remount
        them. With no accounts the check-in says to add one first, as the app's does.
      */}
      <AddEditAccountsDialogBtn
        {...addDialogProps}
        offersBuyToLet={offersBuyToLet(enabledPages, country)}
        partnerMode={partnerMode}
        defaultOpen={arrivedToAdd}
        openRequestKey={openRequestKey}
        showTrigger={false}
      />
      <CheckInSheet
        accountDetails={accountDetails as Array<RawAccountDetail>}
        accounts={accounts}
        // Net worth is there whenever accounts are; with none the check-in has no summary to count.
        basis={netWorth?.basis ?? DEFAULT_NET_WORTH_BASIS}
        checkedIn={!!latestCheckInMonth && latestCheckInMonth >= londonMonth()}
        currentMonth={londonMonth()}
        onOpenChange={setCheckInOpen}
        onSave={saveSnapshot}
        open={checkInOpen}
        returnFocusTo={RETURN_FOCUS_TO}
      />
      {/* Bank sync is deferred (owner ruling), so no bank connection surface shows here. */}
    </PageBody>
  );
};

export default AccountsContainer;
