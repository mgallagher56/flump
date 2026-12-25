import {
  amountText,
  CLEAR_VIEW,
  CLEAR_VIEW_LIST_KEYS,
  CLEAR_VIEW_LISTS,
  figuresOn,
  hasNothingSaved,
  isRounded,
  mainFigures,
  otherTotals,
  rowName,
  shareLine,
  UPDATE,
} from "@flump/copy/clearView";
import type { ClearViewListKey } from "@flump/copy/clearView";
import { HOME_CARDS_ERROR, HOME_TAX_NOT_READ } from "@flump/copy/homeCards";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { selectClearViewFromRows } from "@flump/finance-engine/clear-view";
import type { ClearView as ClearViewFigures, ClearViewRow } from "@flump/finance-engine/clear-view";
import { formatDate } from "@flump/format";
import { useContext, useMemo } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { DataList } from "../../components/DataList/DataList";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { SaveFailure } from "../../components/SaveFailure/SaveFailure";
import { Screen } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { TaxRatesStatusBanner } from "../../components/TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../../components/Text/Text";
import { CHECK_IN } from "../../copy/checkIn";
import { useBudgetEntriesQuery } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { isFeatureOn, useFeatures } from "../../data/features";
import { useProfile } from "../../data/profile";
import { useRefreshTaxRecords, useTaxRecordsQuery } from "../../data/taxRecords";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { checkInRow } from "../../features/check-in/checkInFlow";
import { londonToday } from "../../features/check-in/useCheckInData";
import { useHomeData } from "../../features/home/useHomeData";
import { useProfileSaves } from "../../features/settings/useProfileSaves";
import { isPageShown } from "../../navigation/pageSwitches";
import { ShellContext } from "../../navigation/shell";
import { HideAmountsContext, useAmountsHidden, useHideAmountsHere } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { KeptNotice } from "../Home/KeptNotice";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./ClearView.styles";

/** The page is a tab: the header clears the top and the tab bar the bottom. */
const TAB_EDGES = ["right", "left"] as const;

export interface ClearViewProps {
  /** Sign out, offered by the terms screen. */
  onSignOut: () => void;
  /** The website, for the terms screen. */
  marketingOrigin: string;
  onOpenCheckIn: () => void;
  /** Where what is owned and owed is changed. */
  onOpenAccounts: () => void;
  /** Where money in and out is changed. */
  onOpenBudget: () => void;
  onAddAccount: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

const LIST_AREA = {
  own: "accountsList",
  owe: "accountsList",
  moneyIn: "budget",
  moneyOut: "budget",
} as const;

/**
 * Clear view in place of Home, as web's `ClearViewPage`: a person's main figures as plain lists on
 * one page, with no charts, bubbles or calculators (Marc, 25 Dec 2026). The choice is saved with the
 * account, so web and phone show the same view. It reads what Home reads, and with Hide amounts on
 * every amount is the mask. The tab bar stays, so the other pages are where they always are.
 */
export function ClearView({
  onSignOut,
  marketingOrigin,
  onOpenCheckIn,
  onOpenAccounts,
  onOpenBudget,
  onAddAccount,
  now = () => new Date(),
}: ClearViewProps) {
  const shell = useContext(ShellContext);
  const offline = shell?.offline ?? false;
  const amounts = useHideAmountsHere();
  const { home, checkIn } = useHomeData(now);
  const features = useFeatures({ enabled: !offline });
  const profile = useProfile({ enabled: !offline }).data;
  const { refreshAll } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  const refreshTax = useRefreshTaxRecords();
  const tax = useTaxRecordsQuery({ enabled: !offline });
  const records = tax.data;
  const rows = home.status === "ready" && home.rows.status === "ready" ? home.rows.value : null;
  const view = useMemo(
    () =>
      rows &&
      selectClearViewFromRows({ ...rows, taxRecords: records }, { amountsHidden: amounts.hidden }),
    [rows, records, amounts.hidden],
  );
  // Only a person who has the tax page is told about its records, as on Home.
  const usesTax = isPageShown(profile?.enabledPages, "tax", {
    features,
    country: profile?.country,
  });
  // Offline the figures are the saved ones, so the page carries the day they were saved.
  const savedAt = offline ? shell?.saved?.savedAt : undefined;
  // A slow or failed tax read never holds back the other figures. Only a page that would say nothing
  // is saved waits for it, because a tax record may be all there is.
  const waitsForTax = !offline && records === undefined && !tax.error;
  const loading =
    home.status === "loading" || (view !== null && hasNothingSaved(view) && waitsForTax);
  const skeleton = useDelayedLoading(loading);
  const taxSkeleton = useDelayedLoading(waitsForTax);

  if (home.status === "error" && home.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={home.retry}
        onSignOut={onSignOut}
        edges={TAB_EDGES}
      />
    );
  }
  if (home.status === "notSetUp") {
    return <NotSetUp edges={TAB_EDGES} />;
  }
  const hasAccounts = home.status === "ready" && (home.hero !== null || home.hasClosed);
  const checkInDue =
    hasAccounts && isFeatureOn(features, "checkIn")
      ? checkInRow(checkIn, londonToday(now()))
      : null;
  return (
    <HideAmountsContext.Provider value={amounts}>
      <Screen
        edges={TAB_EDGES}
        testID="clear-view"
        onRefresh={() => Promise.all([refreshAll(), budget.refetch(), refreshTax()])}
      >
        <KeptNotice testID="clear-view-kept" />
        {home.status === "error" ? (
          <ErrorState
            heading={CHECK_IN.loadErrorHeading}
            body={
              home.problem === "outOfStep"
                ? CHECK_IN.loadErrorOutOfStepBody
                : CHECK_IN.loadErrorBody
            }
            retryLabel={CHECK_IN.tryAgain}
            testID="clear-view-error"
            retryTestID="clear-view-retry"
            onRetry={home.retry}
          />
        ) : loading || skeleton ? (
          skeleton ? (
            <Skeleton label={CLEAR_VIEW.loading} lines={6} testID="clear-view-loading" />
          ) : null
        ) : home.status === "ready" && home.rows.status === "outOfStep" ? (
          <ErrorState
            heading={HOME_CARDS_ERROR}
            body={CHECK_IN.loadErrorOutOfStepBody}
            retryLabel={CHECK_IN.tryAgain}
            testID="clear-view-out-of-step"
            retryTestID="clear-view-retry"
            onRetry={home.rows.retry}
          />
        ) : view ? (
          <>
            <Text color="secondary" tabular testID="clear-view-date">
              {figuresOn(formatDate(savedAt === undefined ? now() : new Date(savedAt)))}
            </Text>
            {checkInDue ? (
              <Button
                label={checkInDue.action}
                testID="clear-view-check-in"
                onPress={onOpenCheckIn}
              />
            ) : null}
            <TaxRatesStatusBanner rates={view.ratesNotice} />
            <Figures
              view={view}
              taxNotRead={
                records !== undefined || !usesTax
                  ? null
                  : offline
                    ? "offline"
                    : tax.error
                      ? { retry: () => tax.refetch() }
                      : null
              }
              taxSkeleton={taxSkeleton && waitsForTax && usesTax}
              offline={offline}
              openAreas={{
                accountsList: isFeatureOn(features, "accountsList"),
                budget: isFeatureOn(features, "budget"),
              }}
              onOpenAccounts={onOpenAccounts}
              onOpenBudget={onOpenBudget}
              onAddAccount={onAddAccount}
            />
          </>
        ) : null}
        <SwitchToFullView />
      </Screen>
    </HideAmountsContext.Provider>
  );
}

/** Saved like any other choice, so offline it is kept on the phone and Home shows at once. */
function SwitchToFullView() {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const saves = useProfileSaves();
  return (
    <View style={styles.switch}>
      <Button
        label={CLEAR_VIEW.toFullView}
        variant="outline"
        size="sm"
        pending={saves.busy.has("view")}
        testID="clear-view-switch"
        onPress={() => void saves.save("view", { clearView: false }, CLEAR_VIEW.switchFailed)}
      />
      <SaveFailure message={saves.errors.view} testID="clear-view-switch-error" />
    </View>
  );
}

interface FiguresProps {
  view: ClearViewFigures;
  /** Why the tax estimate cannot be on the page, or null when its records are read or on their way. */
  taxNotRead: "offline" | { retry: () => void } | null;
  /** The tax records are slow to arrive, so their place is kept. */
  taxSkeleton: boolean;
  offline: boolean;
  openAreas: Record<(typeof LIST_AREA)[ClearViewListKey], boolean>;
  onOpenAccounts: () => void;
  onOpenBudget: () => void;
  onAddAccount: () => void;
}

/** What a list draws for an amount, and what a screen reader hears: the mask while they are hidden. */
function useAmountWords() {
  const hidden = useAmountsHidden();
  return (text: string, isAmount: boolean, mask: string = HIDE_AMOUNTS.mask) =>
    hidden && isAmount
      ? { figure: mask, spoken: HIDE_AMOUNTS.spoken }
      : { figure: text, spoken: text };
}

function Figures({
  view,
  taxNotRead,
  taxSkeleton,
  offline,
  openAreas,
  onOpenAccounts,
  onOpenBudget,
  onAddAccount,
}: FiguresProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const amountsHidden = useAmountsHidden();
  const amount = useAmountWords();
  const others = otherTotals(view, amountsHidden);
  const nothingSaved = hasNothingSaved(view);
  return (
    <>
      {nothingSaved ? (
        <Card testID="clear-view-nothing-saved">
          <Text>{CLEAR_VIEW.nothingSaved}</Text>
          {openAreas.accountsList && !offline ? (
            <Button
              label={CLEAR_VIEW.addAccount}
              testID="clear-view-add-account"
              onPress={onAddAccount}
            />
          ) : null}
        </Card>
      ) : (
        <>
          <Card testID="clear-view-figures">
            {mainFigures(view, amountsHidden).map(({ key, label, value, isAmount, hint }) => {
              // Breathing room is a number of months, so its mask has no currency sign.
              const mask = key === "breathingRoom" ? HIDE_AMOUNTS.plainMask : HIDE_AMOUNTS.mask;
              const { figure, spoken } = amount(value, isAmount, mask);
              return (
                <View
                  key={key}
                  accessible
                  accessibilityLabel={`${label}, ${spoken}. ${hint}`}
                  style={styles.figure}
                  testID={`clear-view-figure-${key}`}
                >
                  <Text textStyle="label.md" color="secondary">
                    {label}
                  </Text>
                  <Text textStyle="heading.lg" tabular>
                    {figure}
                  </Text>
                  <Text textStyle="body.sm" color="secondary">
                    {hint}
                  </Text>
                </View>
              );
            })}
          </Card>
          {CLEAR_VIEW_LIST_KEYS.map((key) => (
            <ListSection
              key={key}
              listKey={key}
              view={view}
              onUpdate={
                openAreas[LIST_AREA[key]]
                  ? LIST_AREA[key] === "budget"
                    ? onOpenBudget
                    : onOpenAccounts
                  : null
              }
            />
          ))}
        </>
      )}
      {others.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={CLEAR_VIEW.othersTitle} />
          <DataList
            rows={others.map(({ key, label, amount: total, hint }) => ({
              id: key,
              label,
              ...amount(amountText(total), total !== null),
              note: hint,
            }))}
            testID="clear-view-others"
          />
        </View>
      ) : null}
      {taxNotRead === "offline" ? (
        <Text textStyle="body.sm" color="secondary" testID="clear-view-tax-offline">
          {HOME_TAX_NOT_READ.offline}
        </Text>
      ) : taxNotRead ? (
        <ErrorState
          heading={HOME_TAX_NOT_READ.failed}
          body={CHECK_IN.loadErrorBody}
          retryLabel={CHECK_IN.tryAgain}
          testID="clear-view-tax-error"
          retryTestID="clear-view-tax-retry"
          onRetry={taxNotRead.retry}
        />
      ) : taxSkeleton ? (
        <Skeleton label={CLEAR_VIEW.loading} lines={1} testID="clear-view-tax-loading" />
      ) : null}
      {isRounded(view) ? (
        <Text textStyle="body.sm" color="secondary">
          {CLEAR_VIEW.rounded}
        </Text>
      ) : null}
    </>
  );
}

/** One of the page's four lists, its total last and what net worth leaves out below it. */
function ListSection({
  listKey,
  view,
  onUpdate,
}: {
  listKey: ClearViewListKey;
  view: ClearViewFigures;
  /** Null while the area the list is changed in is closed to the person. */
  onUpdate: (() => void) | null;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const amount = useAmountWords();
  const words = CLEAR_VIEW_LISTS[listKey];
  const content = view[listKey];
  const notCounted = "notCounted" in content ? content.notCounted : [];
  const line = (row: ClearViewRow) => ({
    id: row.id,
    label: rowName(row),
    note: shareLine(row),
    ...amount(amountText(row.amount), row.amount !== null),
  });
  return (
    <View style={styles.section} testID={`clear-view-${listKey}`}>
      <SectionHeader
        title={words.title}
        action={
          onUpdate ? (
            <Button
              label={UPDATE}
              accessibilityLabel={words.update}
              accessibilityRole="link"
              variant="link"
              size="inline"
              testID={`clear-view-${listKey}-update`}
              onPress={onUpdate}
            />
          ) : null
        }
      />
      {content.rows.length > 0 ? (
        <DataList
          rows={[
            ...content.rows.map(line),
            {
              id: "total",
              label: CLEAR_VIEW.total,
              ...amount(amountText(content.total), content.total !== null),
              note:
                listKey === "moneyOut" && view.moneyOutHasSavings ? CLEAR_VIEW.savingsCount : null,
              total: true,
            },
          ]}
          testID={`clear-view-${listKey}-list`}
        />
      ) : notCounted.length === 0 ? (
        <Text color="secondary">{words.empty}</Text>
      ) : null}
      {notCounted.length > 0 ? (
        <DataList
          caption={CLEAR_VIEW.notCounted}
          rows={notCounted.map(line)}
          testID={`clear-view-${listKey}-not-counted`}
        />
      ) : null}
    </View>
  );
}
