import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import {
  ADD_DETAILS,
  accountOption,
  BTL_PROPERTIES_ON_WEBSITE,
  COST,
  emptyWords,
  equityBarShareNote,
  FIGURES,
  FORM_CLOSED,
  FIXED_RATE,
  interestLegend,
  interestShare,
  loanLegend,
  ltvPercent,
  MORTGAGE,
  partialLabel,
  partialPrompt,
  savedFieldsLine,
  savedLine,
  ZONE,
  zoneAnnouncement,
  zoneSummaryModified,
  ZONE_SUMMARY_SAVED,
  zoneSummarySaved,
} from "@flump/copy/mortgage";
import { TAKE_HOME } from "@flump/copy/pension";
import type { AccountLines } from "@flump/finance-engine/accounts";
import {
  calculateMortgageCostSummary,
  fixedRateEndSentence,
  formatRate,
  formatYearsLeft,
  homeEquityParts,
  scenarioMonthlyPayment,
} from "@flump/finance-engine/mortgage";
import type {
  MortgageCategory,
  MortgageChoice,
  MortgageHistory,
  MortgagePageFromRows,
  MortgageScenarioValues,
} from "@flump/finance-engine/mortgage";
import type { MortgageBesidePensionSaved } from "@flump/finance-engine/mortgage-beside-pension";
import {
  getUkTaxYearContext,
  selectBtlPropertyYields,
} from "@flump/finance-engine/self-assessment";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Linking, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { AccountLineChart } from "../../components/AccountLineChart/AccountLineChart";
import { BtlOverview } from "../../components/BtlOverview/BtlOverview";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { KpiStrip } from "../../components/KpiStrip/KpiStrip";
import { formatWholePounds } from "../../components/Money/Money";
import {
  BESIDE_PENSION_START,
  besidePensionInputsChanged,
} from "../../components/MortgageBesidePension/MortgageBesidePension";
import { MortgageDetails } from "../../components/MortgageDetails/MortgageDetails";
import { MortgageEditForm } from "../../components/MortgageEditForm/MortgageEditForm";
import { MortgageEquityBar } from "../../components/MortgageEquityBar/MortgageEquityBar";
import { MortgageRecordedHistory } from "../../components/MortgageRecordedHistory/MortgageRecordedHistory";
import { MortgageWhatIf } from "../../components/MortgageWhatIf/MortgageWhatIf";
import type { MortgageTool } from "../../components/MortgageWhatIf/MortgageWhatIf";
import { OptionList } from "../../components/OptionList/OptionList";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { ScenarioZone } from "../../components/ScenarioZone/ScenarioZone";
import { Screen } from "../../components/Screen/Screen";
import type { ScreenHandle } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SectionIntro } from "../../components/SectionIntro/SectionIntro";
import { SelectField } from "../../components/SelectField/SelectField";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Text } from "../../components/Text/Text";
import { Toast } from "../../components/Toast/Toast";
import { CHECK_IN } from "../../copy/checkIn";
import { OPEN_FLUMP_WEBSITE, websiteButtonName } from "../../copy/navigation";
import { useUkRules } from "../../country/ukRules";
import { useCheckInQueries } from "../../data/checkIn";
import { useFeatures } from "../../data/features";
import { useOutboxContext } from "../../data/OutboxProvider";
import { useTaxRecordsQuery } from "../../data/taxRecords";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import type { FormAccount } from "../../features/accounts/useAccountForm";
import { useSectionIntroProfile } from "../../features/intro/useSectionIntroProfile";
import { openMortgageEdit } from "../../features/mortgage/mortgageEditModel";
import { useMortgageData } from "../../features/mortgage/useMortgageData";
import type { MortgageDataState } from "../../features/mortgage/useMortgageData";
import { useSaveMortgageEdit } from "../../features/mortgage/useSaveMortgageEdit";
import { useKeptAccountNotice } from "../../features/offline/useKeptAccountNotice";
import { ShellContext } from "../../navigation/shell";
import type { WebLink } from "../../navigation/shell";
import { factGridStyles } from "../../theme/factGrid";
import { useMotionPreference } from "../../theme/MotionProvider/MotionProvider";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./Mortgage.styles";

/** Under the stack header, which pads the top. */
const EDGES = ["right", "bottom", "left"] as const;

/** The website pages the Mortgage screen links to: what the app does not have yet. */
export interface MortgageWebLinks {
  /**
   * Web's Mortgage page, where the buy to let properties and their yields are listed: opened
   * offline or when the tax records do not load, since the yields read them (S13, S22 PR D).
   */
  btlProperties: WebLink;
}

/**
 * The Mortgage page's section intros, in order: one at a time, each while its switch is on. The
 * landlord one points at Self Assessment, so it is only for the UK.
 */
const MORTGAGE_PAGE_INTROS = ["mortgage", "landlord"] as const;
const MORTGAGE_PAGE_INTROS_OUTSIDE_UK = ["mortgage"] as const;

export interface MortgageProps {
  onSignOut: () => void;
  marketingOrigin: string;
  links: MortgageWebLinks;
  /** Opens the app's "Mortgage overpayment or ISA" calculator: web's "Overpay or save" (S14). */
  onOpenOverpayOrSave: () => void;
  /** Opens the app's own Mortgage estimates screen: web's header action (S22). */
  onOpenEstimates: () => void;
  /**
   * Opens S8's account form to add a mortgage, its property on this kind: "rental" from the Buy to
   * let tab, as web's add form starts.
   */
  onAddMortgage: (kind: "home" | "rental") => void;
  /** Opens Accounts: buy to let's "Edit on Accounts" once it has properties. */
  onOpenAccounts: () => void;
  /**
   * Opens the what-if on its rate change tool, once per request: Mortgage estimates' "See what a
   * rate change would do to your mortgage" (web's `?tool=rate-change`, choice F).
   */
  openRateChange?: boolean;
  /** Called once a rate change request is taken, so the route can forget it. */
  onRateChangeOpened?: () => void;
  /** Injected clock for tests. */
  now?: () => Date;
}

const open = (link: WebLink) => () => void Linking.openURL(link.url);

/**
 * Your mortgage (E12 S11, plan 9.10c): web's Mortgage page for the same rows, in the approved
 * prototype's order: the line under the header's title, "Mortgage estimates", the Residential and Buy to let
 * tabs (only with both), a picker above the hero (only with two or more of a kind), then the empty,
 * partial or complete state. Complete: the hero, the strip of three, the fixed rate line, "Your
 * details", "What your mortgage costs" (a home's only), the guidance note and the what-if closed
 * under them. Edit opens the mortgage's own short form in a sheet, as web's dialog. Every figure
 * comes from the engine; a renter's screen is the neutral "No mortgage added".
 */
export function Mortgage({
  onSignOut,
  marketingOrigin,
  links,
  onOpenOverpayOrSave,
  onOpenEstimates,
  onAddMortgage,
  onOpenAccounts,
  openRateChange = false,
  onRateChangeOpened,
  now = () => new Date(),
}: MortgageProps) {
  // The tab and the mortgage chosen: on screen only, never stored (coordinator, S11).
  const ukRules = useUkRules();
  const [choice, setChoiceState] = useState<MortgageChoice | null>(null);
  // Each rate change request counts once; the zone opens on its tool when it sees a new count.
  // Decided during render (React's "adjusting state when a prop changes"), so no effect sets state.
  const [rateChangeAsked, setRateChangeAsked] = useState(0);
  // The last request the zone acted on. Kept here, above the zone that remounts per mortgage, so a
  // remount (another mortgage chosen) never reopens the what-if for a request already handled.
  const [rateChangeHandled, setRateChangeHandled] = useState(0);
  // Choosing another mortgage remounts the zone: the request so far counts as handled.
  const setChoice = (next: MortgageChoice) => {
    setRateChangeHandled(rateChangeAsked);
    setEditing(null);
    setSaved(null);
    setChoiceState(next);
  };
  const [editing, setEditing] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ message: string; count: number } | null>(null);
  const [rateChangeRequest, setRateChangeRequest] = useState(false);
  if (openRateChange !== rateChangeRequest) {
    setRateChangeRequest(openRateChange);
    if (openRateChange) {
      setRateChangeAsked((n) => n + 1);
    }
  }
  // Forgetting the request updates the route, so it runs after commit.
  useEffect(() => {
    if (openRateChange) {
      onRateChangeOpened?.();
    }
  }, [openRateChange, onRateChangeOpened]);
  const data = useMortgageData(choice, now);
  const { refreshAll } = useCheckInQueries();
  const skeleton = useDelayedLoading(data.status === "loading");
  // An edit made from here and kept on this phone is said once back here.
  const kept = useKeptAccountNotice();
  const intro = useSectionIntroProfile();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (data.status === "error" && data.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={data.retry}
        onSignOut={onSignOut}
        edges={EDGES}
      />
    );
  }
  if (data.status === "notSetUp") {
    return <NotSetUp edges={EDGES} />;
  }
  const page = data.status === "ready" ? data.page : null;
  const edit = (id: string) => {
    if (page) {
      setChoice({ category: page.category, accountId: id });
    }
    setEditing(id);
  };
  const editingRemoved = page !== null && editing !== null && editing !== page.selectedAccountId;
  return (
    <Screen edges={EDGES} column="wide" testID="mortgage" onRefresh={refreshAll}>
      {/* The title is the header's page title. With no mortgage the empty state explains, as web's. */}
      {page && !page.noAccount ? <Text color="secondary">{MORTGAGE.description}</Text> : null}
      {kept ? <Toast key={kept.count} message={kept.message} testID="mortgage-kept" /> : null}
      {saved ? (
        <Toast key={saved.count} message={saved.message} testID="mortgage-saved-fields" />
      ) : null}
      {editingRemoved ? (
        <Toast
          tone="notice"
          message={`${FORM_CLOSED.title}. ${FORM_CLOSED.description}`}
          testID="mortgage-form-closed"
        />
      ) : null}
      {/* The sections' first-visit intros (web's): Home and mortgage, then Landlord and buy to
          let while that switch is on. The landlord one adds a buy to let mortgage, on the Buy to
          let tab when the page already holds one. */}
      {page && intro.ready ? (
        <SectionIntro
          sections={ukRules ? MORTGAGE_PAGE_INTROS : MORTGAGE_PAGE_INTROS_OUTSIDE_UK}
          enabledPages={intro.enabledPages}
          introsSeen={intro.introsSeen}
          onSeen={intro.onSeen}
          onAction={(section) => {
            if (section !== "landlord") {
              onAddMortgage("home");
              return;
            }
            const btl = page.btlMortgageAccounts[0];
            if (btl) {
              setChoice({ category: "btl", accountId: btl.id ?? null });
            }
            onAddMortgage("rental");
          }}
        />
      ) : null}
      {/* Web's header action on a phone: outlined, at its own width. Estimates work from UK
          lending and tax rules. */}
      {ukRules ? (
        <Button
          label={MORTGAGE.estimates}
          variant="outline"
          size="sm"
          style={styles.action}
          accessibilityRole="link"
          testID="mortgage-estimates"
          onPress={onOpenEstimates}
        />
      ) : null}
      {page?.showCategoryTabs ? (
        <OptionList
          label={MORTGAGE.propertyType}
          // Web names its tabs with aria-label only: read for the group, not shown.
          labelHidden
          options={[
            { value: "residential", label: MORTGAGE.residential },
            { value: "btl", label: MORTGAGE.btl },
          ]}
          value={page.category}
          onChange={(category: MortgageCategory) =>
            setChoice({
              category,
              accountId:
                (category === "btl" ? page.btlMortgageAccounts : page.mortgageAccounts)[0]?.id ??
                null,
            })
          }
          variant="segmented"
          testID="mortgage-tabs"
        />
      ) : null}
      {data.status === "ready" && data.choices.length >= 2 ? (
        <SelectField
          label={MORTGAGE.account}
          options={data.choices.map((c) => ({
            value: c.id,
            label: accountOption(c.name, c.balance),
          }))}
          value={data.page.selectedAccountId ?? data.choices[0]?.id ?? ""}
          onChange={(accountId) => setChoice({ category: data.page.category, accountId })}
          testID="mortgage-picker"
        />
      ) : null}
      <Body
        data={data}
        skeleton={skeleton}
        links={links}
        onOpenOverpayOrSave={onOpenOverpayOrSave}
        onAddMortgage={onAddMortgage}
        onEditMortgage={edit}
        onOpenAccounts={onOpenAccounts}
        rateChangeAsked={rateChangeAsked}
        rateChangeHandled={rateChangeHandled}
        today={now}
      />
      {data.status === "ready" ? (
        <EditSheet
          page={data.page}
          row={data.account}
          choices={data.choices}
          visible={editing !== null && !editingRemoved}
          onSelect={edit}
          onClose={() => setEditing(null)}
          onSaved={(fields, waits) => {
            setEditing(null);
            setSaved((was) =>
              waits ? null : { message: savedFieldsLine(fields), count: (was?.count ?? 0) + 1 },
            );
          }}
        />
      ) : null}
    </Screen>
  );
}

interface EditSheetProps {
  page: MortgagePageFromRows;
  choices: ReadonlyArray<{ id: string; name: string | null; balance: number }>;
  onSelect: (id: string) => void;
  onClose: () => void;
  onSaved: (fields: ReadonlyArray<string>, waits: boolean) => void;
}

function EditSheet({
  visible,
  row,
  ...content
}: EditSheetProps & { visible: boolean; row: FormAccount | null }) {
  const { chosen, system } = useMotionPreference();
  const [saving, setSaving] = useState(false);
  return (
    <SheetModal
      visible={visible}
      form={row?.id}
      animationType={chosen || system ? "none" : "slide"}
      presentationStyle="pageSheet"
      onRequestClose={saving ? undefined : content.onClose}
    >
      {visible && row ? (
        <EditSheetContent {...content} key={row.id} row={row} onSaving={setSaving} />
      ) : null}
    </SheetModal>
  );
}

function EditSheetContent({
  page,
  choices,
  row,
  onSelect,
  onClose,
  onSaved,
  onSaving,
}: EditSheetProps & { row: FormAccount; onSaving: (saving: boolean) => void }) {
  const save = useSaveMortgageEdit();
  const offline = useContext(ShellContext)?.offline ?? false;
  const keepsEdits = useOutboxContext() !== null;
  const scroll = useRef<ScreenHandle>(null);
  return (
    <Screen testID="mortgage-edit-sheet" keyboardAware sheet ref={scroll}>
      <MortgageEditForm
        isBtl={page.isBtl}
        accounts={choices.map((c) => ({ value: c.id, label: accountOption(c.name, c.balance) }))}
        accountId={row.id}
        onSelectAccount={onSelect}
        saved={openMortgageEdit(page, row)}
        mortgageType={page.mortgageType}
        properties={
          page.propertyChoice.status === "ambiguous"
            ? page.propertyChoice.accounts.flatMap((p) =>
                p.id ? [{ id: p.id, name: p.name || ACCOUNT_FORM.propertyFallback }] : [],
              )
            : null
        }
        homeSharePercent={page.homeSharePercent}
        mortgageSharePercent={page.mortgageSharePercent}
        offline={offline && !keepsEdits}
        savesLater={offline && keepsEdits}
        onSave={async (opened, edit) => {
          onSaving(true);
          const result = await save(page, row, opened, edit);
          onSaving(false);
          if (result.status === "saved") {
            onSaved(result.fields, result.kept);
            return null;
          }
          return result;
        }}
        onAlert={() => scroll.current?.scrollToTop()}
        onCancel={onClose}
      />
    </Screen>
  );
}

interface ReadyProps {
  links: MortgageWebLinks;
  onOpenOverpayOrSave: () => void;
  onAddMortgage: MortgageProps["onAddMortgage"];
  onEditMortgage: (id: string) => void;
  onOpenAccounts: () => void;
  /** How many rate change requests have come; a new one opens the what-if on that tool. */
  rateChangeAsked: number;
  /** The last request a zone acted on, so a remounted zone stays closed. */
  rateChangeHandled: number;
  today: () => Date;
}

function Body({
  data,
  skeleton,
  ...props
}: { data: Exclude<MortgageDataState, { status: "notSetUp" }>; skeleton: boolean } & ReadyProps) {
  if (data.status === "error") {
    // Never "No mortgage added" for a failed read; out of step never blames the connection.
    return (
      <ErrorState
        heading={MORTGAGE.loadErrorHeading}
        body={
          data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="mortgage-error"
        retryTestID="mortgage-retry"
        onRetry={data.retry}
      />
    );
  }
  if (data.status === "loading") {
    return skeleton ? (
      <HeroFigure
        label={FIGURES.payment}
        value={null}
        loading
        loadingLabel={MORTGAGE.loading}
        testID="mortgage-hero-loading"
      />
    ) : null;
  }
  return (
    <Ready
      page={data.page}
      btlTerm={data.btlTerm}
      history={data.history}
      lines={data.lines}
      besidePension={data.besidePension}
      {...props}
    />
  );
}

function Ready({
  page,
  btlTerm,
  history,
  lines,
  besidePension,
  links,
  onOpenOverpayOrSave,
  onAddMortgage,
  onEditMortgage,
  onOpenAccounts,
  rateChangeAsked,
  rateChangeHandled,
  today,
}: {
  page: MortgagePageFromRows;
  btlTerm: number;
  history: MortgageHistory | null;
  lines: AccountLines | null;
  besidePension: MortgageBesidePensionSaved;
} & ReadyProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // Restored offline (E12 S7): no add or edit, since each writes. The what-if stays.
  const offline = useContext(ShellContext)?.offline ?? false;
  // The add form starts on the tab's kind: a buy to let mortgage's property is a rental.
  const addMortgage = () => onAddMortgage(page.isBtl ? "rental" : "home");
  const editChosen = () =>
    page.selectedAccountId ? onEditMortgage(page.selectedAccountId) : addMortgage();

  if (page.noAccount) {
    const words = emptyWords(page.isBtl ? "btl" : page.assumesNoMortgage ? "none" : "noAccount");
    return (
      <EmptyState
        title={words.title}
        description={words.description}
        actions={
          offline
            ? []
            : [{ label: words.action, onPress: addMortgage, testID: "mortgage-empty-add" }]
        }
        testID="mortgage-empty"
      />
    );
  }

  if (!page.isComplete) {
    // At most two plain figures, one prompt and one button: no strip of "Not set" and no zone.
    return (
      <Card variant="glass" style={styles.prompt} testID="mortgage-prompt">
        {page.partialFigures.map((figure) => {
          const value =
            figure.kind === "rate"
              ? formatRate(figure.value)
              : figure.kind === "yearsLeft"
                ? formatYearsLeft(figure.value)
                : formatWholePounds(figure.value);
          return (
            <View
              key={figure.kind}
              accessible
              accessibilityLabel={`${partialLabel(figure.kind)}, ${value}`}
              testID={`mortgage-partial-${figure.kind}`}
            >
              <Text textStyle="label.md" color="secondary">
                {partialLabel(figure.kind)}
              </Text>
              <Text textStyle="heading.sm" tabular>
                {value}
              </Text>
            </View>
          );
        })}
        <Text accessibilityRole="header" textStyle="heading.sm" testID="mortgage-prompt-title">
          {partialPrompt(page.isBtl, page.missingMortgageDetails)}
        </Text>
        {offline ? null : (
          <Button label={ADD_DETAILS} testID="mortgage-add-details" onPress={editChosen} />
        )}
      </Card>
    );
  }

  const equity = page.homeEquity;
  const equityParts = equity ? homeEquityParts(equity) : null;
  const jointNote = page.jointBalance ? FIGURES.jointBalance : null;
  const canChooseProperty =
    page.propertyChoice.status === "ambiguous" && page.propertyChoice.accounts.length > 0;
  return (
    <>
      {page.heroIsPayment ? (
        <HeroFigure
          label={FIGURES.payment}
          value={page.storedPayment}
          caption={jointNote ? `${FIGURES.jointPayment}. ${page.heroSubline}` : page.heroSubline}
          testID="mortgage-hero"
        />
      ) : (
        <HeroFigure
          label={FIGURES.balance}
          value={page.loanAmount > 0 ? page.loanAmount : null}
          caption={jointNote ? `${page.heroSubline}. ${jointNote}` : page.heroSubline}
          emptyPrompt={FIGURES.heroEmptyPrompt}
          emptyAction={
            offline
              ? undefined
              : { label: FIGURES.addBalance, onPress: editChosen, testID: "mortgage-add-balance" }
          }
          testID="mortgage-hero"
        />
      )}
      <KpiStrip
        items={[
          page.heroIsPayment
            ? {
                key: "balance",
                label: FIGURES.balance,
                value: page.loanAmount > 0 ? page.loanAmount : null,
                caption: jointNote,
              }
            : {
                key: "payment",
                label: FIGURES.payment,
                value: page.knownMonthlyPayment,
                caption: FIGURES.estimate,
                explain: page.isBtl ? FIGURES.paymentExplainBtl : FIGURES.paymentExplain,
                emptyAction: offline
                  ? undefined
                  : {
                      label: FIGURES.editDetails,
                      onPress: editChosen,
                      testID: "mortgage-edit-details",
                    },
              },
          {
            key: "rate",
            label: FIGURES.rate,
            value: null,
            text: formatRate(page.interestRate),
          },
          {
            key: "ltv",
            label: FIGURES.ltv,
            value: null,
            text: page.loanToValue
              ? ltvPercent(page.loanToValue.percent, page.loanToValue.fractionDigits)
              : undefined,
            explain: page.isBtl ? FIGURES.ltvExplainBtl : FIGURES.ltvExplain,
            emptyNote:
              page.loanToValueGap === "ambiguous-home"
                ? FIGURES.ambiguousHome
                : page.loanToValueGap === "ambiguous-rental"
                  ? FIGURES.ambiguousRental
                  : undefined,
            emptyAction:
              offline || (page.homeAmbiguous && !canChooseProperty)
                ? undefined
                : page.homeAmbiguous
                  ? {
                      // The mortgage's form asks which property it is on.
                      label: page.isBtl ? FIGURES.chooseRental : FIGURES.chooseHome,
                      onPress: editChosen,
                      testID: "mortgage-choose-property",
                    }
                  : page.isBtl
                    ? {
                        label: FIGURES.addPropertyValue,
                        onPress: editChosen,
                        testID: "mortgage-add-value",
                      }
                    : {
                        // The mortgage's form holds the home's value, as it does a rental's, so
                        // Mortgage adds it in place (owner, 12 Dec 2026).
                        label: FIGURES.addHomeValue,
                        onPress: editChosen,
                        testID: "mortgage-add-value",
                      },
          },
        ]}
        testID="mortgage-figures"
      />
      {equityParts ? (
        <MortgageEquityBar
          parts={equityParts}
          isProperty={page.isBtl}
          isShare={(equity?.homeSharePercent ?? 100) < 100}
          shareNote={equityBarShareNote(equity?.homeSharePercent, equity?.mortgageSharePercent)}
        />
      ) : null}
      {lines ? <AccountLineChart domain="mortgage" lines={lines} /> : null}
      <Zone
        page={page}
        noticeAbove={Boolean(lines?.year.estimate)}
        btlTerm={btlTerm}
        besidePension={besidePension}
        btl={
          page.isBtl ? (
            <BtlProperties
              page={page}
              link={links.btlProperties}
              offline={offline}
              onOpenAccounts={onOpenAccounts}
              // Only while the mortgage is on no property: its own form then adds one, linked and
              // let (as "Add the property's value" does). A mortgage already on a property (even
              // one not marked as let) or with two candidates keeps Edit on Accounts.
              onAddProperty={page.propertyChoice.status === "none" ? editChosen : undefined}
              today={today}
            />
          ) : null
        }
        onOpenOverpayOrSave={onOpenOverpayOrSave}
        rateChangeAsked={rateChangeAsked}
        rateChangeHandled={rateChangeHandled}
        today={today}
        details={
          <>
            <MortgageDetails
              isBtl={page.isBtl}
              mortgageType={page.mortgageType}
              remainingTerm={page.remainingTerm}
              accountName={
                page.selectedAccount
                  ? (page.selectedAccount.name ?? MORTGAGE.accountFallback)
                  : null
              }
              savedLine={savedLine(page.lastUpdated)}
              homeEquity={equityParts ? null : equity}
              onEdit={offline ? undefined : editChosen}
            />
            {/* Web's "Your recorded balances", closed, after Your details (E30 v2 V3). */}
            {history ? <MortgageRecordedHistory history={history} /> : null}
            {page.isBtl ? null : <CostDetails page={page} />}
            <ProjectionNotice testID="mortgage-notice" />
          </>
        }
      />
    </>
  );
}

/**
 * The fixed rate line, "Your details" and the what-if zone, which "Try a rate change" opens on
 * the rate change tool. The zone's figures are its own copy of the saved ones: typing in it never
 * changes a saved figure and sends nothing (no storage, no network).
 */
function Zone({
  page,
  noticeAbove,
  btlTerm,
  besidePension,
  btl,
  onOpenOverpayOrSave,
  rateChangeAsked,
  rateChangeHandled,
  today,
  details,
}: {
  page: MortgagePageFromRows;
  noticeAbove: boolean;
  btlTerm: number;
  besidePension: MortgageBesidePensionSaved;
  btl: ReactNode;
  onOpenOverpayOrSave: () => void;
  rateChangeAsked: number;
  rateChangeHandled: number;
  today: () => Date;
  details: ReactNode;
}) {
  const saved = useMemo<MortgageScenarioValues>(
    () => ({
      loanAmount: page.loanAmount,
      interestRate: page.interestRate,
      // Buy to let keeps no term on the page; its what-if starts from the one buy-to-let account's.
      remainingTerm: page.isBtl && page.remainingTerm <= 0 ? btlTerm : page.remainingTerm,
      overpayment: 0,
    }),
    [page.loanAmount, page.interestRate, page.remainingTerm, page.isBtl, btlTerm],
  );
  // Keyed by the chosen mortgage, so another choice starts the zone from its own saved figures.
  return (
    <ZoneFor
      key={`${page.category}-${page.selectedAccountId ?? "none"}`}
      page={page}
      noticeAbove={noticeAbove}
      saved={saved}
      besidePension={besidePension}
      btl={btl}
      onOpenOverpayOrSave={onOpenOverpayOrSave}
      rateChangeAsked={rateChangeAsked}
      rateChangeHandled={rateChangeHandled}
      today={today}
      details={details}
    />
  );
}

function ZoneFor({
  page,
  noticeAbove,
  saved,
  besidePension,
  btl,
  onOpenOverpayOrSave,
  rateChangeAsked,
  rateChangeHandled,
  today,
  details,
}: {
  page: MortgagePageFromRows;
  noticeAbove: boolean;
  saved: MortgageScenarioValues;
  besidePension: MortgageBesidePensionSaved;
  btl: ReactNode;
  onOpenOverpayOrSave: () => void;
  rateChangeAsked: number;
  rateChangeHandled: number;
  today: () => Date;
  details: ReactNode;
}) {
  const [edits, setEdits] = useState<Partial<MortgageScenarioValues>>({});
  const ukRules = useUkRules();
  const offline = useContext(ShellContext)?.offline ?? false;
  // Off until a solicitor has read it, so flags not known count as off here, unlike an open area.
  const besidePensionOpen =
    useFeatures({ enabled: !offline })?.includes("overpayBesidePension") ?? false;
  const offersBesidePension = besidePensionOpen && ukRules && !page.isBtl;
  const [chosenTool, setTool] = useState<MortgageTool>("overpayment");
  // The tool goes with its area; the zone then falls back.
  const tool = chosenTool === "beside-pension" && !offersBesidePension ? "overpayment" : chosenTool;
  const [delta, setDelta] = useState<number | null>(1);
  const [pensionInputs, setPensionInputs] = useState(BESIDE_PENSION_START);
  const [zoneOpen, setZoneOpen] = useState(false);
  // A request from Mortgage estimates opens the zone on its rate change tool, once per request.
  // Decided during render ("adjusting state when a prop changes"). It starts from the last request
  // already handled, which Mortgage keeps above this keyed zone, so a remount stays closed.
  const [rateChangeShown, setRateChangeShown] = useState(rateChangeHandled);
  if (rateChangeAsked !== rateChangeShown) {
    setRateChangeShown(rateChangeAsked);
    if (rateChangeAsked > 0) {
      setTool("rate-change");
      setZoneOpen(true);
    }
  }
  const [month] = useState(today);
  const values: MortgageScenarioValues = { ...saved, ...edits };
  const isModified =
    values.loanAmount !== saved.loanAmount ||
    values.interestRate !== saved.interestRate ||
    values.remainingTerm !== saved.remainingTerm ||
    values.overpayment !== saved.overpayment;
  const resettable =
    isModified || (offersBesidePension && besidePensionInputsChanged(pensionInputs));
  const matchesSaved =
    values.loanAmount === saved.loanAmount &&
    values.interestRate === saved.interestRate &&
    values.remainingTerm === page.remainingTerm;
  const { payment, withOverpayment } = scenarioMonthlyPayment(values, page.mortgageType);
  const announcement =
    isModified && payment > 0 ? zoneAnnouncement(withOverpayment, values.overpayment) : "";
  return (
    <>
      {page.refinanceWarning ? (
        <View testID="mortgage-fixed-rate">
          <Text
            tabular
          >{`${fixedRateEndSentence(page.refinanceWarning)} ${FIXED_RATE.after}`}</Text>
          <Button
            label={FIXED_RATE.model}
            variant="link"
            size="sm"
            testID="mortgage-model-rate-change"
            onPress={() => {
              setTool("rate-change");
              setZoneOpen(true);
            }}
          />
        </View>
      ) : null}
      {btl}
      {details}
      <ScenarioZone
        title={ZONE.title}
        intro={ZONE.intro}
        collapsible
        open={zoneOpen}
        onOpenChange={setZoneOpen}
        showLabel={ZONE.show}
        basis={zoneSummarySaved(saved.loanAmount, saved.interestRate, saved.remainingTerm)}
        summary={announcement ? zoneSummaryModified(announcement) : ZONE_SUMMARY_SAVED}
        isModified={resettable}
        onReset={() => {
          setEdits({});
          setPensionInputs(BESIDE_PENSION_START);
        }}
        announcement={announcement}
        // The pension side works out tax, which the zone's other tools do not.
        noticeLead={tool === "beside-pension" ? TAKE_HOME.unverifiedLead : undefined}
        noticeAbove={noticeAbove}
        showNotice={tool === "beside-pension"}
        testID="mortgage-what-if-zone"
      >
        <MortgageWhatIf
          values={values}
          saved={saved}
          onChange={(key, value) => setEdits((was) => ({ ...was, [key]: value }))}
          mortgageType={page.mortgageType}
          fixEnd={page.isBtl ? null : page.selectedFixEnd}
          currentPayment={matchesSaved ? page.pagePayment : null}
          tool={tool}
          onToolChange={setTool}
          delta={delta}
          onDeltaChange={setDelta}
          // The calculator compares with an ISA, under UK rules.
          overpayOrSave={
            ukRules ? { label: ZONE.overpayOrSave, onPress: onOpenOverpayOrSave } : undefined
          }
          besidePension={
            offersBesidePension
              ? {
                  saved: besidePension,
                  inputs: pensionInputs,
                  onInputsChange: (change) => setPensionInputs((was) => ({ ...was, ...change })),
                }
              : null
          }
          today={month}
        />
      </ScenarioZone>
    </>
  );
}

/**
 * Buy to let's properties and their yields (S22 PR D): web's `BtlOverview`, with rent from the
 * person's tax records through the engine's `selectBtlPropertyYields`, for the tax year web's page
 * uses. Tax records are never kept for offline reading (S13 decision 5), so offline, while they
 * load and when they fail to load it is today's website link, with no yield and no prompt.
 */
function BtlProperties({
  page,
  link,
  offline,
  onOpenAccounts,
  onAddProperty,
  today,
}: {
  page: MortgagePageFromRows;
  link: WebLink;
  offline: boolean;
  onOpenAccounts: () => void;
  onAddProperty?: () => void;
  today: () => Date;
}) {
  const records = useTaxRecordsQuery({ enabled: !offline });
  // The tax year, once per screen, as web reads it once per page.
  const [taxYear] = useState(() => getUkTaxYearContext(today()).ratesYear);
  const rows = offline || records.error ? undefined : records.data;
  const properties = useMemo(
    () => (rows ? selectBtlPropertyYields(page.rentalProperties, rows, taxYear) : null),
    [rows, page.rentalProperties, taxYear],
  );
  if (!properties) {
    return (
      <Button
        label={link.exact ? BTL_PROPERTIES_ON_WEBSITE : OPEN_FLUMP_WEBSITE}
        accessibilityLabel={websiteButtonName(link, BTL_PROPERTIES_ON_WEBSITE)}
        variant="link"
        size="sm"
        accessibilityRole="link"
        testID="mortgage-btl-properties"
        onPress={open(link)}
      />
    );
  }
  return (
    <BtlOverview
      properties={properties}
      onManage={onOpenAccounts}
      onAddProperty={onAddProperty}
      testID="mortgage-btl-overview"
    />
  );
}

const row = (label: string, value: number, testID: string, cell: StyleProp<ViewStyle>) => (
  <View
    accessible
    accessibilityLabel={`${label}, ${formatWholePounds(value)}`}
    style={cell}
    testID={testID}
  >
    <Text textStyle="label.md" color="secondary">
      {label}
    </Text>
    <Text tabular>{formatWholePounds(value)}</Text>
  </View>
);

/**
 * Web's "What your mortgage costs": the saved figures only. On a wide page the costs sit three
 * across, as web's cost list from `sm` (24 across); anywhere else one under another.
 */
function CostDetails({ page }: { page: MortgagePageFromRows }) {
  const theme = useTheme();
  const { wide } = usePageLayout();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const grid = useMemo(() => factGridStyles(theme, 3, "3", "6"), [theme]);
  const cell = wide ? grid.cell : undefined;
  const interestOnly = page.mortgageType === "interest-only";
  const cost = calculateMortgageCostSummary(
    page.loanAmount,
    page.interestRate,
    page.remainingTerm,
    page.mortgageType,
  );
  return (
    <View style={styles.cost} testID="mortgage-cost">
      <SectionHeader
        title={COST.title}
        description={COST.description}
        tile={{ name: "coins", tone: "teal" }}
        testID="mortgage-cost-header"
      />
      <Card variant="glass">
        {cost === null ? (
          <Text color="secondary">{COST.empty}</Text>
        ) : (
          <View testID="mortgage-cost-details">
            <View style={wide ? grid.grid : undefined} testID="mortgage-cost-list">
              {row(COST.totalInterest, cost.totalInterest, "mortgage-cost-interest", cell)}
              {row(COST.totalPaid, cost.totalPaid, "mortgage-cost-total", cell)}
              {interestOnly
                ? row(COST.loanAtEnd, page.loanAmount, "mortgage-cost-loan-at-end", cell)
                : null}
            </View>
            <Text tabular>{interestShare(cost.interestPercentage)}</Text>
            <Text textStyle="body.sm" color="secondary" tabular>
              {loanLegend(interestOnly, page.loanAmount)}
            </Text>
            <Text textStyle="body.sm" color="secondary" tabular>
              {interestLegend(cost.totalInterest)}
            </Text>
          </View>
        )}
      </Card>
    </View>
  );
}
