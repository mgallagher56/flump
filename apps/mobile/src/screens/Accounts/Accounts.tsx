import { ACCOUNT_FORM, CLOSE_ACCOUNT, QUICK_BALANCE } from "@flump/copy/accountForms";
import {
  ACCOUNTS,
  isaAllowanceRowId,
  STUDENT_LOAN_FACTS,
  studentLoanFootnote,
  typeLine,
} from "@flump/copy/accounts";
import { isOwedAccountType } from "@flump/finance-engine/accounts";
import { useContext, useMemo, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { AccountGroup } from "../../components/AccountGroup/AccountGroup";
import { AccountRow } from "../../components/AccountRow/AccountRow";
import { linkInset } from "../../components/AccountRow/AccountRow.styles";
import { Button } from "../../components/Button/Button";
import { ClosedAccounts } from "../../components/ClosedAccounts/ClosedAccounts";
import { DocumentPicture } from "../../components/DocumentPicture/DocumentPicture";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { asideWidth } from "../../components/HeroFigure/HeroFigure.styles";
import { NetWorthBasisLine } from "../../components/NetWorthBasisLine/NetWorthBasisLine";
import { NetWorthTrendBars } from "../../components/NetWorthTrendBars/NetWorthTrendBars";
import {
  TREND_PLOT_HEIGHT,
  trendFillHeight,
} from "../../components/NetWorthTrendBars/NetWorthTrendBars.styles";
import { PageGrid } from "../../components/PageGrid/PageGrid";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { OFFLINE_EDITS, rowNotes } from "../../copy/offline";
import { useUkRules } from "../../country/ukRules";
import { useAccountWrites } from "../../data/accountWrites";
import { isFeatureOn, useFeatures } from "../../data/features";
import { useOutboxContext, useWaitingRows } from "../../data/OutboxProvider";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import type { AccountRow as Row } from "../../features/accounts/accountsModel";
import { accountTypeTile, GROUP_TILE } from "../../features/accounts/accountTiles";
import { useAccountsList } from "../../features/accounts/useAccountsData";
import type { AccountsListState } from "../../features/accounts/useAccountsData";
import { useKeptAccountNotice } from "../../features/offline/useKeptAccountNotice";
import { usePageActions } from "../../navigation/pageActions";
import { ShellContext } from "../../navigation/shell";
import { HideAmountsContext, useAmountsHidden, useHideAmountsHere } from "../../theme/hideAmounts";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./Accounts.styles";

/** The list sits under the tab header and above the tab bar, which pad the top and bottom. */
const TAB_EDGES = ["right", "left"] as const;

export interface AccountsProps {
  onSignOut: () => void;
  marketingOrigin: string;
  onOpenAccount: (id: string) => void;
  /** Opens the account's page with its quick balance update open (a swipe on its row). */
  onUpdateBalance: (id: string) => void;
  /** Opens the account's edit form (a swipe on its row). */
  onEditAccount: (id: string) => void;
  /** Opens the add form (E12 S8). */
  onAddAccount: () => void;
  /** Opens the add form as web's "Add an estimate" does: a home, your own estimate. */
  onAddEstimate: () => void;
  /** A save that went through but left something out, said once at the top (web's toast). */
  notice?: string | null;
  onOpenHistory: () => void;
  onOpenCheckIn: () => void;
  /** Opens the app's net worth choices (Settings, Profile, E12 S9). */
  onChangeWhatCounts: () => void;
  onOpenSavings: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

/**
 * The Accounts tab (E12 S6, plan 9.9): the total of the accounts listed with what it leaves out,
 * the way to history and the check-in, then what you own, what you owe and what is not counted,
 * each row one account. Laid out as the approved prototype (W1): the page's line under the title,
 * the hero card, then each group under its stamp tile with a tile on every row. "Add account" is
 * the page's own action in the quick actions plus menu (build spec, 10 Dec 2026), and the empty
 * state's button.
 * With Hide amounts on (E12 S18) every amount here, saved figures offline included, is the mask.
 */
export function Accounts({
  onSignOut,
  marketingOrigin,
  onOpenAccount,
  onUpdateBalance,
  onEditAccount,
  onAddAccount,
  onAddEstimate,
  notice = null,
  onOpenHistory,
  onOpenCheckIn,
  onChangeWhatCounts,
  onOpenSavings,
  now = () => new Date(),
}: AccountsProps) {
  const { state, refresh } = useAccountsList(now);
  const amounts = useHideAmountsHere();
  // A change made from here (an estimate's mortgage link, an edit) and kept on this phone is said
  // once back here.
  const kept = useKeptAccountNotice();
  // Said here, not in the list: the row reopened goes, and its list with it when it was the last.
  const [reopened, setReopened] = useState<{ message: string; count: number } | null>(null);
  if (state.status === "error" && state.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={state.retry}
        onSignOut={onSignOut}
        edges={TAB_EDGES}
      />
    );
  }
  if (state.status === "notSetUp") {
    return <NotSetUp edges={TAB_EDGES} />;
  }
  return (
    <HideAmountsContext.Provider value={amounts}>
      <Screen edges={TAB_EDGES} column="wide" testID="accounts" onRefresh={refresh}>
        <Toast message={notice} tone="notice" testID="accounts-notice" />
        {kept ? <Toast key={kept.count} message={kept.message} testID="accounts-kept" /> : null}
        {reopened ? (
          <Toast key={reopened.count} message={reopened.message} testID="accounts-reopened" />
        ) : null}
        <Body
          state={state}
          onReopened={(name) =>
            setReopened((last) => ({
              message: `${CLOSE_ACCOUNT.rowReopened(name)}. ${CLOSE_ACCOUNT.rowReopenedNext}`,
              count: (last?.count ?? 0) + 1,
            }))
          }
          onOpenAccount={onOpenAccount}
          onUpdateBalance={onUpdateBalance}
          onEditAccount={onEditAccount}
          onAddAccount={onAddAccount}
          onAddEstimate={onAddEstimate}
          onOpenHistory={onOpenHistory}
          onOpenCheckIn={onOpenCheckIn}
          onChangeWhatCounts={onChangeWhatCounts}
          onOpenSavings={onOpenSavings}
        />
      </Screen>
    </HideAmountsContext.Provider>
  );
}

function Body({
  state,
  onReopened,
  onOpenAccount,
  onUpdateBalance,
  onEditAccount,
  onAddAccount,
  onAddEstimate,
  onOpenHistory,
  onOpenCheckIn,
  onChangeWhatCounts,
  onOpenSavings,
}: {
  state: Exclude<AccountsListState, { status: "notSetUp" }>;
  onReopened: (name: string) => void;
} & Pick<
  AccountsProps,
  | "onOpenAccount"
  | "onUpdateBalance"
  | "onEditAccount"
  | "onAddAccount"
  | "onAddEstimate"
  | "onOpenHistory"
  | "onOpenCheckIn"
  | "onChangeWhatCounts"
  | "onOpenSavings"
>) {
  const ukRules = useUkRules();
  const writes = useAccountWrites();
  // Saved figures shown offline (E12 S7): adding writes, so no way in is offered.
  const offline = useContext(ShellContext)?.offline ?? false;
  const offersCheckIn = isFeatureOn(useFeatures({ enabled: !offline }), "checkIn");
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // The page's main action lives in the plus menu ("On this page"), never offline or on an error.
  usePageActions(
    offline || state.status === "error"
      ? []
      : [
          {
            id: "add-account",
            label: ACCOUNTS.addAccount,
            onPress: onAddAccount,
            sameAs: "addAccount",
          },
        ],
  );
  // Nothing for 200 ms, then blocks for at least 400 ms. A refetch keeps the list on screen.
  const skeleton = useDelayedLoading(state.status === "loading");
  // Hidden (E12 S18, owner decision 9 Dec 2026): the below-zero note would give a masked
  // balance's sign away, so it is left out while amounts are hidden.
  const hidden = useAmountsHidden();
  const waiting = useWaitingRows();
  // With changes kept on the phone to send later, a balance can still be changed offline.
  const keepsEdits = useOutboxContext() !== null;
  // The row a swipe has open: one at a time.
  const [swiped, setSwiped] = useState<string | null>(null);
  const layout = usePageLayout();
  const { wide } = layout;
  const { fontScale } = useWindowDimensions();
  const textScale = useTextScale();
  if (state.status === "error") {
    // Never "No accounts yet", an empty list or £0; out of step never blames the connection.
    return (
      <ErrorState
        heading={CHECK_IN.loadErrorHeading}
        body={
          state.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="accounts-error"
        retryTestID="accounts-retry"
        onRetry={state.retry}
      />
    );
  }
  if (state.status === "loading" || skeleton) {
    return skeleton ? (
      <HeroFigure
        label={ACCOUNTS.heroLabel}
        value={null}
        loading
        loadingLabel={ACCOUNTS.loading}
        // Room for the trend bars, as Home's skeleton keeps it, so the hero does not grow when
        // they arrive. On a wide page, the height the filling bars take in the aside's width.
        loadingSlotHeight={
          wide
            ? trendFillHeight(theme, asideWidth(theme, layout, fontScale), fontScale)
            : TREND_PLOT_HEIGHT
        }
        loadingSlotAside
        testID="accounts-loading"
      />
    ) : null;
  }
  const { list } = state;
  const closed = (
    <ClosedAccounts
      accounts={state.closed}
      waiting={waiting}
      onOpenAccount={onOpenAccount}
      onReopen={
        offline
          ? undefined
          : async (account) => {
              const result = await writes.setClosed(account.id, false, account.updatedAt);
              if (result.status === "saved") {
                onReopened(account.name);
              }
              return result;
            }
      }
    />
  );
  if (!list) {
    return (
      <>
        <Text color="secondary">{ACCOUNTS.pageDescription}</Text>
        <EmptyState
          title={state.closed.length > 0 ? ACCOUNTS.emptyOpenTitle : ACCOUNTS.emptyTitle}
          description={ACCOUNTS.emptyDescription}
          actions={
            offline
              ? []
              : [
                  {
                    label: ACCOUNTS.addAccount,
                    variant: "primary",
                    onPress: onAddAccount,
                    testID: "accounts-add-account",
                  },
                ]
          }
          // The page's own picture, as web's empty Accounts (A11).
          illustration={<DocumentPicture scene="empty-accounts" testID="accounts-empty-picture" />}
          testID="accounts-empty"
        />
        {state.closed.length > 0 ? (
          <Button
            label={ACCOUNTS.seeHowItHasChanged}
            variant="link"
            size="inline"
            accessibilityRole="link"
            testID="accounts-view-history"
            onPress={onOpenHistory}
          />
        ) : null}
        {closed}
      </>
    );
  }
  // Hidden: grouped by kind alone, so a balance below zero is not given away by its group. Rows are
  // keyed by account id, so only an account that changes group remounts on the switch.
  const own = hidden ? list.byKind.own : list.own;
  const owe = hidden ? list.byKind.owe : list.owe;
  const accountRow = (r: Row) => (
    <AccountRow
      name={r.name}
      typeLine={typeLine(r)}
      tile={accountTypeTile(r.type)}
      balance={r.balance}
      note={rowNotes([
        r.belowZeroToCheck && !hidden ? ACCOUNTS.belowZeroToCheck : null,
        // A change kept on this phone while offline (11 December 2026).
        waiting.has(r.id) ? OFFLINE_EDITS.notSent : null,
      ])}
      testID={`account-row-${r.id}`}
      // Web's Accounts rows carry no chevron: the row opens the account page all the same.
      chevron={false}
      onPress={() => onOpenAccount(r.id)}
      // The account page's own two buttons, offered when it offers them.
      swipe={
        offline && !keepsEdits
          ? undefined
          : {
              open: swiped === r.id,
              onOpenChange: (open) => setSwiped(open ? r.id : null),
              actions: [
                {
                  id: "update",
                  label: isOwedAccountType(r.type)
                    ? QUICK_BALANCE.openOwed
                    : QUICK_BALANCE.openBalance,
                  onPress: () => onUpdateBalance(r.id),
                },
                { id: "edit", label: ACCOUNT_FORM.edit, onPress: () => onEditAccount(r.id) },
              ],
            }
      }
    />
  );
  const groupRows = (rows: ReadonlyArray<Row>) => {
    const isa = ukRules ? isaAllowanceRowId(rows) : undefined;
    return rows.map((r) => (
      <View key={r.id}>
        {accountRow(r)}
        {r.id === isa ? (
          <View style={[styles.rowLink, { paddingLeft: linkInset(theme.spacing, textScale) }]}>
            <Button
              label={ACCOUNTS.seeIsaAllowance}
              accessibilityRole="link"
              variant="link"
              size="sm"
              testID="accounts-isa-allowance"
              onPress={onOpenSavings}
            />
          </View>
        ) : null}
      </View>
    ));
  };
  return (
    <>
      {/* Web's page header on a phone: its line. Its action is in the quick actions plus menu. */}
      <View style={styles.intro} testID="accounts-intro">
        <Text color="secondary">{ACCOUNTS.pageDescription}</Text>
      </View>
      <HeroFigure
        label={ACCOUNTS.heroLabel}
        value={list.netWorth}
        working={list.workings.netWorth}
        // Home's trend bars (Trello backlog, 18 Dec 2026): a tap names a month and its figure.
        // Under the figure on a phone, beside it and larger on a wide page, as on Home.
        aside={
          list.trend ? (
            <NetWorthTrendBars trend={list.trend} fill={wide} testID="accounts-net-worth-trend" />
          ) : null
        }
        testID="accounts-hero"
      />
      {/* Web's netWorthAfter: the basis line and the history link side by side when they fit,
          in one inline link style, then the check-in button, close together under the hero. */}
      <View style={styles.afterHero} testID="accounts-after-hero">
        <View style={styles.links} testID="accounts-links">
          <NetWorthBasisLine
            leftOut={list.leftOut}
            alwaysShowLink
            choicesAvailable={list.choicesAvailable}
            onChangeWhatCounts={onChangeWhatCounts}
            onAddEstimate={offline ? undefined : onAddEstimate}
            testID="accounts-basis-line"
          />
          <Button
            label={ACCOUNTS.seeHowItHasChanged}
            variant="link"
            size="inline"
            accessibilityRole="link"
            testID="accounts-view-history"
            onPress={onOpenHistory}
          />
        </View>
        {offersCheckIn ? (
          <Button
            label={ACCOUNTS.startCheckIn}
            variant="outline"
            testID="accounts-open-check-in"
            onPress={onOpenCheckIn}
          />
        ) : null}
      </View>
      {/* Web's groupsGrid: what you own and what you owe side by side on a wide page, so a name
          sits near its figure, 32 apart; a lone last group keeps its column, as web's grid leaves
          it. On a phone, one column with the page's own gap, as before. */}
      <PageGrid gap={wide ? "8" : "density.gap"} oddLastSpans={false} testID="accounts-groups">
        {own.length > 0 ? (
          <AccountGroup
            title={ACCOUNTS.ownTitle}
            description={ACCOUNTS.ownDescription}
            tile={GROUP_TILE.own}
            total={
              own.length > 1
                ? {
                    label: ACCOUNTS.ownTotal,
                    value: list.totalOwn,
                    working: list.workings.totalAssets,
                  }
                : null
            }
            testID="accounts-own"
          >
            {groupRows(own)}
          </AccountGroup>
        ) : null}
        {owe.length > 0 ? (
          <AccountGroup
            title={ACCOUNTS.oweTitle}
            description={ACCOUNTS.oweDescription}
            tile={GROUP_TILE.owe}
            total={
              owe.length > 1
                ? {
                    label: ACCOUNTS.oweTotal,
                    value: list.totalOwe,
                    working: list.workings.totalLiabilities,
                  }
                : null
            }
            footnote={list.countedStudentLoan ? studentLoanFootnote(true, ukRules) : null}
            testID="accounts-owe"
          >
            {groupRows(owe)}
          </AccountGroup>
        ) : null}
        {list.children.length > 0 ? (
          <AccountGroup
            title={ACCOUNTS.childrenTitle}
            description={ACCOUNTS.childrenDescription}
            tile={GROUP_TILE.children}
            total={
              list.children.length > 1
                ? { label: ACCOUNTS.childrenTotal, value: list.childrenTotal }
                : null
            }
            testID="accounts-children"
          >
            {groupRows(list.children)}
          </AccountGroup>
        ) : null}
        {list.notCounted.length > 0 ? (
          <AccountGroup
            title={ACCOUNTS.notCountedTitle}
            description={ACCOUNTS.notCountedDescription}
            tile={GROUP_TILE.notCounted}
            footnote={list.leftOutStudentLoan && ukRules ? STUDENT_LOAN_FACTS : null}
            testID="accounts-not-counted"
          >
            {groupRows(list.notCounted)}
          </AccountGroup>
        ) : null}
      </PageGrid>
      {closed}
    </>
  );
}
