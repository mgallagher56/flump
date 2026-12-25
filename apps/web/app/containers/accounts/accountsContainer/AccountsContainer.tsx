import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import { ACCOUNTS } from "@flump/copy/accounts";
import type { RawAccountDetail } from "@flump/finance-engine";
import {
  DEFAULT_NET_WORTH_BASIS,
  propertyPrefillFor,
  withClosedAccounts,
} from "@flump/finance-engine";
import type { MortgageLike } from "@flump/finance-engine";
import { Plus } from "@flump/icons/web";
import { Button, EmptyState, InlineAlert, PageBody, PageHeader } from "@repo/ui";
import type { PageAction } from "@repo/ui";
import { lazy, Suspense, useEffect, useEffectEvent, useMemo, useState } from "react";
import type { FC } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import {
  fetchAddEditAccountsDialog,
  fetchedAddEditAccountsDialog,
} from "~/components/dialogs/addEditAccountsDialog/addEditAccountsDialogFile";
import {
  ADD_ACCOUNT_ROUTE,
  CHECK_IN_ROUTE,
  QUICK_ACTIONS_BUTTON_ID,
} from "~/components/navigation/quickActions";
import { buildAccountRows } from "~/features/accounts/accountRows";
import {
  AccountsGroupList,
  HISTORY_HREF,
} from "~/features/accounts/components/AccountsGroupList/AccountsGroupList";
import { HouseholdViewSwitch } from "~/features/household/components/HouseholdViewSwitch/HouseholdViewSwitch";
import type { HouseholdViewMode } from "~/features/household/household";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import {
  CheckInSheet,
  firstShownElement,
} from "~/features/snapshot/components/CheckInSheet/CheckInSheet";
import { londonMonth } from "~/features/snapshot/snapshotModel";
import { useSaveSnapshot } from "~/features/snapshot/useSaveSnapshot";
import { useLateComponent } from "~/hooks/useLateComponent";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useSavedProfile } from "~/hooks/useUserProfile";
import type { loader } from "~/routes/app.accounts._index";
import { offersBuyToLet } from "~/utils/buyToLetOffers";
import { isFeatureOn } from "~/utils/rollout";
import { emptyWrap, historyLink } from "./AccountsContainer.styles";

/* Loaded when the switch is first set to the household: most people have none, so its code and
   currency conversion stay out of the page's first load (W1 G11). */
const HouseholdAccountsView = lazy(async () => {
  const module =
    await import("~/features/household/components/HouseholdAccountsView/HouseholdAccountsView");
  return { default: module.HouseholdAccountsView };
});

/* The same for the closed accounts, at the foot of the page: only people who closed one load it. */
const ClosedAccounts = lazy(async () => {
  const module = await import("~/features/accounts/components/ClosedAccounts/ClosedAccounts");
  return { default: module.ClosedAccounts };
});

const ADD_HREF = ADD_ACCOUNT_ROUTE;
const CHECK_IN_HREF = CHECK_IN_ROUTE;

// Opened from "?checkIn=1", the check-in returns focus to the "Start monthly check-in" shown from
// md, or on a phone to the quick actions button whose menu opened it.
const RETURN_FOCUS_TO = firstShownElement(["accounts-open-check-in", QUICK_ACTIONS_BUTTON_ID]);

/**
 * The accounts list (E16 PR 5): the h1, then net worth once with the page's main action at the
 * end of its links row (button placement option B), then what you own and what you owe. No
 * summary strip: the list is the summary.
 */
const AccountsContainer: FC = () => {
  const {
    accounts = [],
    closedAccounts = [],
    accountDetails = [],
    netWorth = null,
    netWorthTrend = null,
    latestCheckInMonth = null,
    householdView = null,
  } = useLoaderData<typeof loader>();
  const [chosenView, setViewMode] = useState<HouseholdViewMode>("me");
  // The switch goes with the household, so a reload without it puts the whole page back on Me.
  const viewMode: HouseholdViewMode = householdView ? chosenView : "me";
  const { partnerMode, enabledPages, country } = useSavedProfile();
  // Before hydration the buttons are plain links (#701): "?add=1" and "?checkIn=1" open the add
  // dialog or the check-in on arrival, then the parameter is removed so a reload does not reopen.
  const [params, setParams] = useSearchParams();
  const [addPropertyMode, setAddPropertyMode] = useState(false);
  const [openRequestKey, setOpenRequestKey] = useState(0);
  const [addNotOpened, setAddNotOpened] = useState(false);
  const {
    Late: AddAccountDialog,
    open: openLateAddAccount,
    isSlow: isAddAccountSlow,
  } = useLateComponent(fetchedAddEditAccountsDialog, fetchAddEditAccountsDialog);
  const requestAdd = (asProperty = false) => {
    setAddNotOpened(false);
    openLateAddAccount(
      () => {
        setAddPropertyMode(asProperty);
        setOpenRequestKey((k) => k + 1);
      },
      () => setAddNotOpened(true),
    );
  };
  // Read at the time, so the effect below runs on the params alone.
  const onAddParam = useEffectEvent(requestAdd);
  const offersCheckIn = isFeatureOn(useRolloutFeatures(), "checkIn");
  const [checkInOpen, setCheckInOpen] = useState(offersCheckIn && params.get("checkIn") === "1");
  // Each arrival, and each time a link is followed again while the page is open (the phone quick
  // actions menu, the empty state included), opens its flow: a new open request, not a first
  // render's initial state.
  useEffect(() => {
    const add = params.get("add");
    if (add === "1" || add === "property") {
      onAddParam(add === "property");
    }
    if (offersCheckIn && params.get("checkIn") === "1") {
      setCheckInOpen(true);
    }
    if (params.has("add") || params.has("checkIn")) {
      const next = new URLSearchParams(params);
      next.delete("add");
      next.delete("checkIn");
      setParams(next, { replace: true, preventScrollReset: true });
    }
  }, [offersCheckIn, params, setParams]);
  // The page's main action, decided here once: Add account, with the check-in (while its area is
  // open) beside it from md.
  // A phone shows neither in the page: the quick actions menu lists both under "On this page".
  const pageActions: Array<PageAction> = [
    ...(offersCheckIn
      ? [
          {
            id: "accounts-open-check-in",
            label: ACCOUNTS.startCheckIn,
            variant: "outline",
            href: CHECK_IN_HREF,
            onSelect: () => setCheckInOpen(true),
            quickAction: "checkIn",
          } satisfies PageAction,
        ]
      : []),
    {
      id: "add-account-link",
      label: ACCOUNT_FORM.addTitle,
      icon: Plus,
      href: ADD_HREF,
      onSelect: () => requestAdd(),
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

  const closedRows = useMemo(
    () =>
      closedAccounts.map((account) => ({
        id: String(account.id),
        name: String(account.name ?? ""),
        type: String(account.type ?? ""),
        closedOn: String(account.closedOn),
        updatedAt:
          "updatedAt" in account && typeof account.updatedAt === "string"
            ? account.updatedAt
            : undefined,
      })),
    [closedAccounts],
  );

  // Kept once shown: opening the last one again empties the list before it can say it is done.
  const [showsClosed, setShowsClosed] = useState(false);
  if (closedRows.length > 0 && !showsClosed) {
    setShowsClosed(true);
  }

  const checkInAccounts = useMemo(
    () => withClosedAccounts({ accounts, closedAccounts }),
    [accounts, closedAccounts],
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
        description={ACCOUNTS.pageDescription}
        // The page icon, empty or filled in; the empty state below has none, so one is in view.
        illustration="empty-accounts"
        title={ACCOUNTS.pageTitle}
      />

      {addNotOpened && <InlineAlert tone="danger">{ACCOUNTS.formNotOpened}</InlineAlert>}
      {isAddAccountSlow && <InlineAlert tone="info">{ACCOUNTS.openingForm}</InlineAlert>}

      {householdView ? <HouseholdViewSwitch value={viewMode} onChange={setViewMode} /> : null}

      {householdView && viewMode === "household" ? (
        <Suspense fallback={null}>
          <HouseholdAccountsView data={householdView} />
        </Suspense>
      ) : hasAccounts && netWorth ? (
        <AccountsGroupList
          leftOut={netWorth.leftOut}
          netWorth={netWorth.netWorth}
          netWorthTrend={netWorthTrend}
          pageActions={pageActions}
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
                  {ACCOUNT_FORM.addTitle}
                </a>
              </Button>
            }
            description={ACCOUNTS.emptyDescription}
            headingLevel="h2"
            title={closedRows.length > 0 ? ACCOUNTS.emptyOpenTitle : ACCOUNTS.emptyTitle}
          />
        </div>
      )}
      {/* With only closed accounts there is no net worth card to hold this link. */}
      {viewMode === "me" && !hasAccounts && closedRows.length > 0 ? (
        <Button asChild className={historyLink()} size="sm" variant="link">
          <Link data-testid="accounts-view-history" id="accounts-view-history" to={HISTORY_HREF}>
            {ACCOUNTS.seeHowItHasChanged}
          </Link>
        </Button>
      ) : null}
      {viewMode === "me" && showsClosed ? (
        <Suspense fallback={null}>
          <ClosedAccounts accounts={closedRows} />
        </Suspense>
      ) : null}
      {/*
        One add dialog and one check-in for the page, outside the empty and filled branches, so a
        link followed in either state opens them and adding the first account does not remount
        them. With no accounts the check-in says to add one first, as the app's does. The add
        dialog is there from the first request, and opens on each new key.
      */}
      {AddAccountDialog && openRequestKey > 0 && (
        <AddAccountDialog
          {...addDialogProps}
          offersBuyToLet={offersBuyToLet(enabledPages, country)}
          partnerMode={partnerMode}
          openRequestKey={openRequestKey}
          showTrigger={false}
        />
      )}
      <CheckInSheet
        accountDetails={accountDetails as Array<RawAccountDetail>}
        // The closed ones too, so the summary's change on last month counts what they held.
        accounts={checkInAccounts}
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
