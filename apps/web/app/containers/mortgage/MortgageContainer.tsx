import {
  AccountListResponse,
  CreateAccountResponse,
  UpdateAccountResponse,
  usesUkRules,
} from "@flump/api-contract";
import type { UpdateAccountRequest } from "@flump/api-contract";
import { ACCOUNT_FORM } from "@flump/copy/accountForms";
import {
  ADD_DETAILS,
  COST,
  emptyWords,
  FIGURES,
  FORM_CLOSED,
  lastUpdatedWords,
  MORTGAGE,
  partialPrompt,
  ZONE,
  zoneAnnouncement,
  zoneSummaryModified,
  ZONE_SUMMARY_SAVED,
  equityBarShareNote,
} from "@flump/copy/mortgage";
import {
  BUY_TO_LET_PROPERTY_LABEL,
  btlAccountTerm as btlAccountTermFrom,
  formatYearsLeft,
  getCurrentUKTaxYear,
  HOME_ESTIMATE_LABEL,
  monthlyMortgagePayment,
  mortgageAccountFigures,
  propertyForMortgage,
  pickHomeProperty,
  rateFractionDigits,
  scenarioMonthlyPayment,
  selectMortgageHistory,
  selectMortgagePageFromRows,
  storedMonthlyPayment,
  isClosedAccount,
  homeEquityParts,
} from "@flump/finance-engine";
import type { HomeProperty, MortgageChoice, MortgagePageRow } from "@flump/finance-engine";
import { selectBtlPropertyYields } from "@flump/finance-engine/self-assessment";
import { Coins } from "@flump/icons/web";
import {
  Button,
  CollapsibleDrawer,
  DELTA_PANEL_COPY,
  PageSection,
  EmptyState,
  HeroFigure,
  KpiCard,
  KpiStrip,
  LiveRegion,
  Money,
  Num,
  PageBody,
  PageHeader,
  ProjectionNotice,
  ScenarioZone,
  Tabs,
  useOptionalToast,
} from "@repo/ui";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import { useLoaderData, useNavigate, useRevalidator, useSearchParams } from "react-router";
import { AccountLineChart } from "~/components/charts/AccountLineChart/AccountLineChart";
import { LazyAddEditAccountsDialog } from "~/components/dialogs/lazyAddEditAccountsDialog";
import { ACCOUNTS_ACTION, ACCOUNTS_ROUTE } from "~/components/navigation/navConfig";
import { PageHelp } from "~/features/intro/components/PageHelp/PageHelp";
import { SectionIntro } from "~/features/intro/components/SectionIntro/SectionIntro";
import { BtlOverview } from "~/features/mortgage/components/BtlOverview/BtlOverview";
import { MortgageAlerts } from "~/features/mortgage/components/MortgageAlerts/MortgageAlerts";
import { LazyMortgageBesidePension } from "~/features/mortgage/components/MortgageBesidePension/lazyMortgageBesidePension";
import type { BesidePensionInputs } from "~/features/mortgage/components/MortgageBesidePension/MortgageBesidePension";
import {
  LazyMortgageEditDialog,
  preloadMortgageEditDialog,
} from "~/features/mortgage/components/MortgageEditDialog/lazyMortgageEditDialog";
import { MortgageEquityBar } from "~/features/mortgage/components/MortgageEquityBar/MortgageEquityBar";
import { MortgageRecordedHistory } from "~/features/mortgage/components/MortgageRecordedHistory/MortgageRecordedHistory";
import { MortgageScenarioInputs } from "~/features/mortgage/components/MortgageScenarioInputs/MortgageScenarioInputs";
import { MortgageSummary } from "~/features/mortgage/components/MortgageSummary/MortgageSummary";
import { MortgageTracker } from "~/features/mortgage/components/MortgageTracker/MortgageTracker";
import { OverpaymentSimulator } from "~/features/mortgage/components/OverpaymentSimulator/OverpaymentSimulator";
import { LazyOverpayVsSaveCompare } from "~/features/mortgage/components/OverpayVsSaveCompare/lazyOverpayVsSaveCompare";
import { RateChangeTool } from "~/features/mortgage/components/RateChangeTool/RateChangeTool";
import { useAddParam } from "~/hooks/useAddParam";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useScenarioState } from "~/hooks/useScenarioState";
import { useUkRules } from "~/hooks/useUkRules";
import { normalizeProfile, useSavedProfile, useUserProfile } from "~/hooks/useUserProfile";
import type { loader } from "~/routes/app.mortgage";
import { apiFetch, apiFetchAll } from "~/services/api-client";
import { BackendError } from "~/services/backend-error";
import { CONFLICT_MESSAGE, isConflict, versionEtag } from "~/services/conflict";
import { offersBuyToLet } from "~/utils/buyToLetOffers";
import { buildWorkspacePicture } from "~/utils/financialPicture";
import { roundTo2dp } from "~/utils/roundTo2dp";
import {
  pageRoot,
  partialStack,
  plainFigure,
  plainFigureLabel,
  plainFigures,
  plainFigureValue,
  promptBlock,
  promptDivider,
  promptStatus,
  promptTitle,
  savedSection,
  tabPanel,
} from "./MortgageContainer.styles";

/**
 * The Mortgage page's section intros, in order: one at a time, each while its switch is on. The
 * landlord one points at Self Assessment, so it is only for the UK.
 */
const MORTGAGE_PAGE_INTROS = ["mortgage", "landlord"] as const;
const MORTGAGE_PAGE_INTROS_OUTSIDE_UK = ["mortgage"] as const;

/**
 * The term typed as years and months, in whole months (1..600), or 0 when nothing usable is typed.
 * A blank part counts as 0, so "18" years and "" months is 216 months.
 */
const typedTermMonths = (years: string, months: string): number => {
  const part = (text: string) => (text.trim() === "" ? 0 : Number(text));
  const total = Math.round(part(years) * 12 + part(months));
  return Number.isFinite(total) && total > 0 ? Math.min(600, Math.max(1, total)) : 0;
};

const formatList = (items: Array<string>): string =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/** Shown when the mortgage figures were stored but the home value was not. */
export const HOME_VALUE_NOT_SAVED =
  "We saved your mortgage details but could not save your home value. Try again.";

/** The account row fields this page reads and the saves write. */
type PropertyRow = MortgagePageRow;

type ScenarioTool = "overpayment" | "rate-change" | "overpay-vs-save" | "beside-pension";
type PropertyCategory = "residential" | "btl";

const SCENARIO_TOOLS = [
  { value: "overpayment", label: ZONE.overpay },
  { value: "rate-change", label: ZONE.rateChange },
  { value: "overpay-vs-save", label: ZONE.overpayOrSave },
] as const;

/** Drawn only where the `overpayBesidePension` area is on, for a home's mortgage under UK rules. */
const BESIDE_PENSION_TOOL = { value: "beside-pension", label: ZONE.besidePension } as const;

const CATEGORY_TABS = [
  { value: "residential", label: MORTGAGE.residential },
  { value: "btl", label: MORTGAGE.btl },
] as const;

/** Its own inputs, null where the tool starts. */
const BESIDE_PENSION_INPUTS: BesidePensionInputs = {
  payIn: null,
  growthPct: null,
  withdrawalTaxPct: null,
  years: null,
};

const isScenarioTool = (value: string | null): value is ScenarioTool =>
  value === BESIDE_PENSION_TOOL.value || SCENARIO_TOOLS.some((tool) => tool.value === value);

const isPropertyCategory = (value: string): value is PropertyCategory =>
  CATEGORY_TABS.some((tab) => tab.value === value);

const SCENARIO_ZONE_ID = "mortgage-scenario";

const scrollToId = (id: string) => {
  document.getElementById(id)?.scrollIntoView?.({ behavior: "smooth", block: "start" });
};

/** True until the loaded row is the version a save on this page made, or a later one. */
const isAhead = (patch: { updatedAt?: string }, row: { updatedAt?: unknown } | undefined) =>
  !(Date.parse(String(row?.updatedAt)) >= Date.parse(String(patch.updatedAt)));

type EditField = "balance" | "rate" | "term" | "fixEnd" | "payment" | "type" | "home";

type AccountPatches = Record<string, UpdateAccountRequest & { updatedAt?: string }>;

/** What this page saved on an account before, unless the row has moved on since. */
const livePatch = (
  patches: AccountPatches,
  rows: ReadonlyArray<{ id?: string; updatedAt?: unknown }>,
  id: string,
) => {
  const patch = patches[id];
  return patch &&
    isAhead(
      patch,
      rows.find((row) => row.id === id),
    )
    ? patch
    : undefined;
};

const longDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

const MortgageContainer: FC = () => {
  const {
    accounts = [],
    accountDetails = [],
    userProfile,
    taxRecords = [],
    currentMonth,
    balanceLines,
  } = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile, updateProfile } = useUserProfile();
  const ukRules = useUkRules();
  // Off until a solicitor has read it, so flags not known count as off here, unlike an open area.
  const besidePensionOpen = useRolloutFeatures()?.includes("overpayBesidePension") ?? false;
  const [today] = useState(() => new Date());
  const revalidator = useRevalidator();
  const { formatCurrency } = useFormatCurrency();

  // Loader data only (audit slice 8): this page's saved profile, else the root loader's.
  const profileFacts = useMemo(
    () => (userProfile ? normalizeProfile(userProfile) : profile),
    [userProfile, profile],
  );

  // What the person picked on this page, and its last save. The mortgage shown and its figures are
  // read from the saved rows below, never copied into state, so they follow every reload.
  const [choice, setChoice] = useState<MortgageChoice | null>(null);
  const [lastSave, setLastSave] = useState<{ accountId: string | null; at: string } | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  // The mortgage the edit form was filled in from.
  const [editAccountId, setEditAccountId] = useState<string | null>(null);
  // The form is mounted on the first request and stays, so closing it runs as before.
  const [editRequested, setEditRequested] = useState(false);
  useEffect(preloadMortgageEditDialog, []);
  // Mortgage adds its own account in place (owner, 12 Dec 2026: Accounts is the shared data, not
  // where an area sends people to add): the home form, opened on this kind, saved by Accounts'
  // action. "?add=1" (Home's "Add your mortgage") opens it on arrival.
  const [addRequestKey, setAddRequestKey] = useState(0);
  const { partnerMode } = useSavedProfile();
  // The add form opens on buy to let (rental) for the landlord intro's action, even before the
  // page holds any; otherwise on the open tab's kind.
  const [addBuyToLet, setAddBuyToLet] = useState(false);
  const openAddMortgage = () => {
    setIsEditing(false);
    setAddBuyToLet(false);
    setAddRequestKey((key) => key + 1);
  };
  const openAddBuyToLet = () => {
    setIsEditing(false);
    setAddBuyToLet(true);
    setAddRequestKey((key) => key + 1);
  };
  useAddParam(openAddMortgage);
  const [editLoanAmount, setEditLoanAmount] = useState<number>(userProfile?.mortgageBalance ?? 0);
  // Held as strings so a cleared field stays empty instead of showing 0.
  const [editInterestRate, setEditInterestRate] = useState("");
  const [editTermYears, setEditTermYears] = useState("");
  const [editTermMonths, setEditTermMonths] = useState("");
  // Prefills the term fields from a term in years (stored as whole months), empty when unset.
  const setEditTerm = (termYears: number) => {
    const total = termYears > 0 ? Math.round(termYears * 12) : 0;
    setEditTermYears(total > 0 ? String(Math.floor(total / 12)) : "");
    setEditTermMonths(total > 0 ? String(total % 12) : "");
  };
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  // The "Saved ..." line clears itself after 3 seconds; the timer goes with the page, so it never
  // sets state after the page (or a test's environment) is gone.
  const saveMessageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (saveMessageTimer.current !== null) {
        clearTimeout(saveMessageTimer.current);
      }
    },
    [],
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  // Seeded from the selected account's repayment type when the dialog opens (startEditing).
  const [editMortgageType, setEditMortgageType] = useState<"repayment" | "interest-only">(
    "repayment",
  );
  const [editFixEndDate, setEditFixEndDate] = useState("");
  // The monthly payment typed in the form; sent only when it differs from the stored one.
  const [editMonthlyPayment, setEditMonthlyPayment] = useState<number | null>(null);
  // The home value typed in the form; sent only when it differs from the stored one.
  const [editHomeValue, setEditHomeValue] = useState<number | null>(null);
  const [editPropertyId, setEditPropertyId] = useState("");
  // The fields the person changed in the open form. Only these are sent, so a figure changed or
  // removed somewhere else while the form is open is never put back.
  const editTouched = useRef(new Set<EditField>());
  const touching =
    <V,>(edited: EditField, set: (value: V) => void) =>
    (value: V) => {
      editTouched.current.add(edited);
      set(value);
    };
  // Account fields saved on this page, laid over the loader rows until the reload brings that
  // version or a later one, so the picture below reads what was just stored.
  const [accountPatches, setAccountPatches] = useState<AccountPatches>({});
  // True while the edit dialog's save is being sent.
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  // The one financial picture (E23/E32): fix-end dates are read from it, never recomputed here.
  // Built from saved rows plus what this page has just saved.
  const pictureAccounts = useMemo(
    () =>
      accounts.map((account: { id?: string; updatedAt?: string }) => {
        const patch = account.id ? accountPatches[account.id] : undefined;
        return patch && isAhead(patch, account) ? { ...account, ...patch } : account;
      }),
    [accounts, accountPatches],
  );
  /** What "Overpay beside a pension" reads: the saved pay, pension contribution and pots. */
  const besidePensionSaved = useMemo(
    () => ({ profile: profileFacts, accounts: pictureAccounts, details: accountDetails }),
    [profileFacts, pictureAccounts, accountDetails],
  );

  const picture = useMemo(
    () =>
      buildWorkspacePicture({
        userProfile,
        accounts: pictureAccounts,
        accountDetails,
      }),
    [userProfile, pictureAccounts, accountDetails],
  );
  // The page's saved figures and rules, worked out once in the engine from the patched rows
  // (E12 S11). Nothing a slider does below can change them.
  const page = useMemo(
    () =>
      selectMortgagePageFromRows({
        accounts: pictureAccounts,
        details: accountDetails,
        profile: {
          hasMortgage: profileFacts.hasMortgage,
          housingStatus: profileFacts.housingStatus,
          mortgageBalance: profileFacts.mortgageBalance,
          updatedAt: (userProfile as { updatedAt?: string } | undefined)?.updatedAt,
        },
        today,
        choice,
        lastSave,
      }),
    [
      pictureAccounts,
      accountDetails,
      profileFacts.hasMortgage,
      profileFacts.housingStatus,
      profileFacts.mortgageBalance,
      userProfile,
      today,
      choice,
      lastSave,
    ],
  );
  const { category: propertyCategory, isBtl, selectedAccountId } = page;
  const { loanAmount, interestRate, remainingTerm } = page;
  const offersBesidePension = besidePensionOpen && ukRules && !isBtl;
  const { selectedFixEnd, storedPayment } = page;
  const balanceLine = selectedAccountId ? balanceLines?.[selectedAccountId] : undefined;
  const noticeOnChart = Boolean(balanceLine?.year.ahead.length);
  const equityParts = page.homeEquity ? homeEquityParts(page.homeEquity) : null;
  const { selectedMortgageRow, homeRow, homeAmbiguous, rentalProperties } = page;
  // The edit dialog takes the rows as the loader sent them.
  const categoryAccounts = page.categoryAccounts as Array<any>;
  const { savedPropertyValue, mortgageSharePercent, homeSharePercent, mortgageType } = page;
  const selectedFixEndDate = selectedFixEnd?.date ?? null;

  // The selected mortgage's recorded balances against its schedule, equity and savings (E30 v2
  // V3): worked out in the engine from the saved rows, or null below two recorded months.
  const recordedHistory = useMemo(
    () =>
      currentMonth
        ? selectMortgageHistory({
            accounts: pictureAccounts,
            details: accountDetails,
            mortgageId: selectedAccountId,
            currentMonth,
          })
        : null,
    [pictureAccounts, accountDetails, selectedAccountId, currentMonth],
  );

  // What can be stored: a mortgage account holds balance and rate, and a residential one also
  // its term, fixed rate end and payment. Anything else would only be held in memory, so the
  // edit form does not offer it.
  const canSaveFigures = !!selectedAccountId;
  const canSaveTerm = !isBtl && !!selectedAccountId;

  // Scenario state: seeded from the saved figures above, in memory only (no storage, no network,
  // no money in the URL).
  // Buy to let keeps no term on the profile, so the what-if tools start from the term saved on the
  // one buy-to-let mortgage account when there is exactly one (P40). Read only: nothing is written.
  const btlAccountTerm = useMemo(() => btlAccountTermFrom(accounts), [accounts]);
  const savedFigures = useMemo(
    () => ({
      loanAmount,
      interestRate,
      remainingTerm:
        propertyCategory === "btl" && remainingTerm <= 0 ? btlAccountTerm : remainingTerm,
      overpayment: 0,
    }),
    [loanAmount, interestRate, remainingTerm, propertyCategory, btlAccountTerm],
  );
  const scenario = useScenarioState(savedFigures);
  const besidePension = useScenarioState(BESIDE_PENSION_INPUTS);
  /** Every tool back to where it starts: on Reset, and when another mortgage is shown. */
  const { reset: resetScenario } = scenario;
  const { reset: resetBesidePension } = besidePension;
  const resetTools = useCallback(() => {
    resetScenario();
    resetBesidePension();
  }, [resetScenario, resetBesidePension]);
  useEffect(resetTools, [resetTools, propertyCategory, selectedAccountId]);
  const [scenarioTool, setScenarioTool] = useState<ScenarioTool>("overpayment");
  // The zone starts closed below the saved figures (UX S11); a "Model this" link opens it.
  const [scenarioOpen, setScenarioOpen] = useState(false);

  const openScenarioTool = (tool: ScenarioTool) => {
    setScenarioTool(tool);
    setScenarioOpen(true);
    scrollToId(SCENARIO_ZONE_ID);
  };

  // The mortgage in the form was removed somewhere else: what was typed belongs to no saved
  // mortgage, so the form closes and never saves it to the one now shown.
  const editingRemoved = isEditing && editAccountId !== null && editAccountId !== selectedAccountId;
  const toast = useOptionalToast()?.toast;
  useEffect(() => {
    if (editingRemoved) {
      setIsEditing(false);
      toast?.({ ...FORM_CLOSED, tone: "warning" });
    }
  }, [editingRemoved, toast]);

  const startEditing = () => {
    // Held while the form is open, so a mortgage added elsewhere never takes its place.
    setChoice({ category: propertyCategory, accountId: selectedAccountId });
    setEditAccountId(selectedAccountId);
    setEditLoanAmount(loanAmount);
    setEditInterestRate(interestRate > 0 ? String(interestRate) : "");
    setEditTerm(remainingTerm);
    setSaveError(null);
    setEditMortgageType(mortgageType);
    setEditFixEndDate(selectedFixEndDate ?? "");
    setEditMonthlyPayment(storedPayment > 0 ? storedPayment : null);
    setEditHomeValue(savedPropertyValue > 0 ? savedPropertyValue : null);
    setEditPropertyId("");
    editTouched.current.clear();
    setEditRequested(true);
    setIsEditing(true);
  };

  const handleSaveMortgageDetails = async () => {
    // One save at a time: a second click while one is being sent does nothing (the ref catches a
    // click before the disabled Save button has rendered).
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveMortgageDetails();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const saveMortgageDetails = async () => {
    const rate = Math.max(0, Number(editInterestRate));
    // Term is stored in whole months (1..600).
    const termMonths = typedTermMonths(editTermYears, editTermMonths);
    setSaveError(null);
    const saved: Array<string> = [];
    // A typed property value above 0; an emptied field never clears or deletes a stored value.
    // Rounded to pence, as the API takes money to 2 decimal places.
    const typedHome =
      editHomeValue !== null && editHomeValue > 0 ? roundTo2dp(editHomeValue) : null;
    let propertySaved = false;
    // Set once the mortgage figures are stored, so a failed property value save says what was kept.
    let mortgageStored = false;
    // The Property account this save wrote to, so a refused write drops its stale copy.
    let propertyIdTouched: string | null = null;
    // The mortgage account's version: the loader's, or the one its last save returned.
    let mortgageVersion: unknown = selectedMortgageRow?.updatedAt;
    const patchProperty = async (property: PropertyRow & { id: string }, balance: number) => {
      const propertyId = property.id;
      propertyIdTouched = propertyId;
      const updated = await apiFetch(`/accounts/${propertyId}`, {
        method: "PATCH",
        body: { balance },
        schema: UpdateAccountResponse,
        ifMatch: versionEtag(property.updatedAt),
      });
      setAccountPatches((prev) => ({
        ...prev,
        [propertyId]: {
          ...livePatch(prev, accounts, propertyId),
          balance,
          updatedAt: updated.updatedAt,
        },
      }));
    };
    try {
      if (!isBtl) {
        await updateProfile({ hasMortgage: true });
      }
      if (selectedAccountId) {
        // The proxy adds the session; the browser never holds a token. Term is stored in
        // months, and the balance on a liability account is stored as a negative figure. Only
        // what differs from the saved account is sent.
        const body: UpdateAccountRequest = {};
        const storedRate = Number(selectedMortgageRow?.interestRate) || 0;
        const storedTermMonths = Number(selectedMortgageRow?.termMonths) || 0;
        const touched = editTouched.current;
        if (editLoanAmount > 0 && touched.has("balance") && editLoanAmount !== loanAmount) {
          body.balance = -editLoanAmount;
        }
        if (rate > 0 && touched.has("rate") && rate !== storedRate) {
          body.interestRate = rate;
        }
        if (
          canSaveTerm &&
          termMonths > 0 &&
          touched.has("term") &&
          termMonths !== storedTermMonths
        ) {
          body.termMonths = termMonths;
        }
        // An emptied date clears the stored one.
        const fixEnd = editFixEndDate.trim() === "" ? null : editFixEndDate.trim();
        if (canSaveTerm && touched.has("fixEnd") && fixEnd !== (selectedFixEndDate ?? null)) {
          body.fixedRateEndDate = fixEnd;
        }
        // An emptied payment clears the stored one; an unchanged one is not sent.
        const payment =
          editMonthlyPayment !== null && editMonthlyPayment > 0 ? editMonthlyPayment : null;
        if (
          canSaveTerm &&
          touched.has("payment") &&
          payment !== (storedPayment > 0 ? storedPayment : null)
        ) {
          body.monthlyContribution = payment;
        }
        // The repayment type is stored on the account, and sent only when the user changed it:
        // the form opens on the saved type, or on a stand-in when none is saved, and a stand-in
        // the user did not touch is not an answer.
        if (touched.has("type") && editMortgageType !== mortgageType) {
          body.repaymentType = editMortgageType;
        }
        // Which property the mortgage is on, asked only when more than one could be it. One link
        // answers it for every page that reads the home.
        if (homeAmbiguous && editPropertyId !== "") {
          body.linkedAccountId = editPropertyId;
        }
        if (Object.keys(body).length > 0) {
          const accountId = selectedAccountId;
          const updated = await apiFetch(`/accounts/${accountId}`, {
            method: "PATCH",
            body,
            schema: UpdateAccountResponse,
            ifMatch: versionEtag(mortgageVersion),
          });
          mortgageVersion = updated.updatedAt;
          // Stored now: a retry for the home value alone never sends these again.
          for (const stored of ["balance", "rate", "term", "fixEnd", "payment", "type"] as const) {
            touched.delete(stored);
          }
          setAccountPatches((prev) => ({
            ...prev,
            [accountId]: {
              ...livePatch(prev, accounts, accountId),
              ...body,
              updatedAt: updated.updatedAt,
            },
          }));
        }
        if (body.repaymentType !== undefined) {
          saved.push("repayment type");
        }
        if (body.balance !== undefined) {
          saved.push("balance");
        }
        if (body.interestRate !== undefined) {
          saved.push("interest rate");
        }
        if (body.termMonths !== undefined) {
          saved.push("term");
        }
        if (body.fixedRateEndDate !== undefined) {
          saved.push("fixed rate end date");
        }
        if (body.monthlyContribution !== undefined) {
          saved.push("monthly payment");
        }
        if (body.linkedAccountId !== undefined) {
          saved.push("property");
        }
      }
      mortgageStored = true;
      // The property value is stored on a Property account. With two or more candidates the form
      // does not offer it (no way to tell which to change).
      if (
        !homeAmbiguous &&
        typedHome !== null &&
        editTouched.current.has("home") &&
        typedHome !== savedPropertyValue
      ) {
        if (homeRow?.id) {
          await patchProperty({ ...homeRow, id: homeRow.id }, typedHome);
          propertySaved = true;
        } else if (selectedAccountId) {
          const mortgageId = selectedAccountId;
          // Residential: ask the backend first, so a home added since this page loaded (another
          // tab, or this dialog reopened before the reload) is updated rather than added twice.
          let existing: HomeProperty<PropertyRow> = { status: "none" };
          if (!isBtl) {
            const current = (await apiFetchAll("/accounts", {
              schema: AccountListResponse,
            })) as Array<PropertyRow>;
            existing = pickHomeProperty(
              current.filter((a) => !!a.id && !isClosedAccount(a)),
              { forMortgageId: mortgageId },
            );
          }
          if (existing.status === "one" && existing.account.id) {
            await patchProperty({ ...existing.account, id: existing.account.id }, typedHome);
            propertySaved = true;
          } else if (existing.status === "none") {
            // The mortgage exists already, so the property is added on its own and then linked
            // to it. It takes the mortgage's ownership and share, so net worth never counts a
            // whole property against half a mortgage, and its kind follows the mortgage's.
            const joint = mortgageSharePercent !== null;
            const created = await apiFetch("/accounts", {
              method: "POST",
              body: {
                name: isBtl ? BUY_TO_LET_PROPERTY_LABEL : HOME_ESTIMATE_LABEL,
                type: "Property",
                accountSubtype: isBtl ? "rental" : "home",
                balance: typedHome,
                ownership: joint ? "joint" : "sole",
                ...(joint && { sharePercent: mortgageSharePercent }),
              },
              schema: CreateAccountResponse,
            });
            propertySaved = true;
            try {
              const linked = await apiFetch(`/accounts/${mortgageId}`, {
                method: "PATCH",
                body: { linkedAccountId: created.id },
                schema: UpdateAccountResponse,
                ifMatch: versionEtag(mortgageVersion),
              });
              setAccountPatches((prev) => ({
                ...prev,
                [mortgageId]: {
                  ...livePatch(prev, accounts, mortgageId),
                  linkedAccountId: created.id,
                  updatedAt: linked.updatedAt,
                },
              }));
            } catch (error) {
              // The property is saved and is still found as the only candidate; only the link
              // is missing, and the reload below shows the saved rows.
              console.error("Failed to link the property to the mortgage:", error);
            }
          }
        }
        // Two possible homes found at save time: neither is written.
        if (propertySaved) {
          saved.push(isBtl ? "property value" : "home value");
        }
      }
      // Reload saved data after any stored change (audit slice 8, L63), so loan to value, equity
      // and the next page read what was saved, not this page's copy.
      if (saved.length > 0) {
        void revalidator.revalidate();
      }
      setLastSave({ accountId: selectedAccountId, at: new Date().toISOString() });
      setSaveMessage(saved.length > 0 ? `Saved ${formatList(saved)}` : "No changes to save");
      setIsEditing(false);
      if (saveMessageTimer.current !== null) {
        clearTimeout(saveMessageTimer.current);
      }
      saveMessageTimer.current = setTimeout(() => setSaveMessage(null), 3000);
    } catch (error) {
      console.error("Failed to save mortgage details:", error);
      setSaveMessage(null);
      if (mortgageStored) {
        // The mortgage figures were stored before the property value failed: reload them, keep
        // the form. A refused property write (changed somewhere else) also drops its stale copy.
        const homeId = propertyIdTouched;
        if (isConflict(error) && homeId) {
          setAccountPatches((prev) => {
            const { [homeId]: _dropped, ...rest } = prev;
            return rest;
          });
        }
        void revalidator.revalidate();
        setSaveError(HOME_VALUE_NOT_SAVED);
        return;
      }
      if (isConflict(error)) {
        // Changed somewhere else: drop this page's copy of the account and reload the saved one.
        // The edit dialog stays open with what was typed.
        if (selectedAccountId) {
          const accountId = selectedAccountId;
          setAccountPatches((prev) => {
            const { [accountId]: _dropped, ...rest } = prev;
            return rest;
          });
        }
        void revalidator.revalidate();
        // A refused profile save has already said so in a toast (useUserProfile): once is enough.
        const fromProfile = error instanceof BackendError && error.endpoint === "/user-profile";
        setSaveError(fromProfile ? null : CONFLICT_MESSAGE);
        return;
      }
      setSaveError("We could not save your mortgage details. Nothing has changed. Try again.");
    }
  };

  // Buy to let never asks for years left: many are interest-only.
  const { currentMonthlyPayment, missingMortgageDetails, isComplete } = page;

  // ?tool= opens a what-if tool once the zone is on the page (it is hidden until the figures it
  // needs are saved).
  const askedTool = searchParams.get("tool");
  const toolParam =
    askedTool === BESIDE_PENSION_TOOL.value && !offersBesidePension ? null : askedTool;
  const handledToolParam = useRef<string | null>(null);
  useEffect(() => {
    if (!isComplete || !isScenarioTool(toolParam) || handledToolParam.current === toolParam) {
      return;
    }
    handledToolParam.current = toolParam;
    setScenarioTool(toolParam);
    setScenarioOpen(true);
    scrollToId(SCENARIO_ZONE_ID);
  }, [toolParam, isComplete]);

  // Property value is only ever what the user entered; it is never derived from the loan. Loan
  // to value is the whole loan over the whole property value (E34), and the fix-end line shows
  // within six months of the end and once it has ended.
  const { refinanceWarning, hasBtl, showCategoryTabs } = page;

  // Choosing the account in the edit dialog shows it on the page and fills in the form from it. The choice itself is not stored.
  const selectAccount = (id: string | null) => {
    // The save being sent is for the mortgage in the form, which then closes.
    if (savingRef.current) {
      return;
    }
    setChoice({ category: propertyCategory, accountId: id });
    setEditAccountId(id);
    setEditPropertyId("");
    const figures = id
      ? mortgageAccountFigures(pictureAccounts, accountDetails, id)
      : { balance: 0, rate: 0, term: 0 };
    setEditLoanAmount(figures.balance);
    setEditInterestRate(figures.rate > 0 ? String(figures.rate) : "");
    setEditTerm(figures.term);
    const fixEnd = id
      ? picture.fixedRateEnds.find((fact) => fact.accountId === id)?.date
      : undefined;
    setEditFixEndDate(fixEnd ?? "");
    const payment = storedMonthlyPayment(pictureAccounts, id);
    setEditMonthlyPayment(payment > 0 ? payment : null);
    const row = page.categoryAccounts.find((account) => account.id === id);
    const type = row?.repaymentType ?? (isBtl ? "interest-only" : "repayment");
    setEditMortgageType(type);
    // The home this mortgage is on, never the one the form showed before.
    const property = propertyForMortgage(
      pictureAccounts as Array<PropertyRow>,
      row ?? null,
      propertyCategory,
    );
    const home = property.status === "one" ? Number(property.account.balance) : 0;
    setEditHomeValue(home > 0 ? home : null);
    editTouched.current.clear();
  };

  // Each tab opens on its first mortgage: buy to let never reads the profile (HM-4).
  const switchToCategory = (category: PropertyCategory) => {
    setChoice({ category, accountId: null });
    setIsEditing(false);
    setLastSave(null);
  };

  // Headline outcome only; empty (nothing announced) until balance, rate and term are all known.
  const mortgageHeadline =
    isComplete && (storedPayment > 0 || currentMonthlyPayment > 0)
      ? `Monthly mortgage payment ${formatCurrency(storedPayment > 0 ? storedPayment : currentMonthlyPayment)}`
      : "";

  // The rental properties listed in the buy to let overview, by name, each with its gross yield
  // for the current tax year from the rent linked to it in Self Assessment (L22).
  const btlProperties = selectBtlPropertyYields(
    rentalProperties,
    taxRecords,
    getCurrentUKTaxYear(),
  );

  const editTermTotal = typedTermMonths(editTermYears, editTermMonths);
  const editPayment =
    editLoanAmount > 0 && Number(editInterestRate) > 0 && editTermTotal > 0
      ? monthlyMortgagePayment(
          editLoanAmount,
          Number(editInterestRate),
          editTermTotal / 12,
          editMortgageType,
        )
      : null;
  // The one payment figure on the page: the saved payment, else the estimate.
  const { knownMonthlyPayment, pagePayment } = page;

  // "Last updated" for the Saved line: this session's save, else the newest stored month for the
  // linked account, else when the profile was last changed.
  const lastUpdated = useMemo(() => {
    const at = page.lastUpdated;
    if (!at) {
      return null;
    }
    if (at.kind === "day") {
      return lastUpdatedWords(longDate(at.iso));
    }
    const month = new Date(at.year, at.month - 1, 1).toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
    });
    return lastUpdatedWords(month);
  }, [page.lastUpdated]);

  // Scenario outputs. These read scenario values only, and nothing above reads them.
  const scenarioValues = scenario.values;
  // The rate-change tool starts from the saved payment only while the scenario's balance, rate
  // and term are still the saved ones; once any moves, both of its figures come from the formula.
  const scenarioMatchesSaved =
    scenarioValues.loanAmount === loanAmount &&
    scenarioValues.interestRate === interestRate &&
    scenarioValues.remainingTerm === remainingTerm;
  const { payment: scenarioPayment, withOverpayment } = scenarioMonthlyPayment(
    scenarioValues,
    mortgageType,
  );
  const scenarioAnnouncement =
    scenario.isModified && scenarioPayment > 0
      ? zoneAnnouncement(withOverpayment, scenarioValues.overpayment)
      : "";

  const { selectedAccount } = page;
  // The page shows the whole loan; net worth elsewhere counts the user's share (E34).
  const jointBalanceNote = page.jointBalance ? FIGURES.jointBalance : undefined;

  // Two or more possible properties: the value comes from Accounts, where each one is kept.
  const homeFromAccounts = homeAmbiguous;
  const propertyOptions =
    page.propertyChoice.status === "ambiguous"
      ? page.propertyChoice.accounts.flatMap((p) =>
          p.id ? [{ id: p.id, name: p.name || ACCOUNT_FORM.propertyFallback }] : [],
        )
      : [];

  const editDialog = (
    <>
      {editRequested && (
        <Suspense fallback={null}>
          <LazyMortgageEditDialog
            canSaveFigures={canSaveFigures}
            canSaveTerm={canSaveTerm}
            editFixEndDate={editFixEndDate}
            editInterestRate={editInterestRate}
            editLoanAmount={editLoanAmount}
            editMortgageType={editMortgageType}
            editPayment={editPayment}
            editTermMonths={editTermMonths}
            editTermYears={editTermYears}
            mortgageAccounts={categoryAccounts}
            open={isEditing && !editingRemoved}
            propertyCategory={propertyCategory}
            saveError={saveError}
            selectedAccountId={selectedAccountId}
            onAddAccount={openAddMortgage}
            onEditFixEndDateChange={touching("fixEnd", setEditFixEndDate)}
            onEditInterestRateChange={touching("rate", setEditInterestRate)}
            editMonthlyPayment={editMonthlyPayment}
            editHomeValue={homeFromAccounts ? null : editHomeValue}
            homeSharePercent={homeSharePercent}
            mortgageSharePercent={mortgageSharePercent}
            homeValueMode={homeFromAccounts ? "fromAccounts" : "input"}
            editPropertyId={editPropertyId}
            propertyOptions={propertyOptions}
            onEditPropertyChange={selectedAccountId ? setEditPropertyId : undefined}
            onEditHomeValueChange={touching("home", setEditHomeValue)}
            onEditLoanAmountChange={touching("balance", setEditLoanAmount)}
            onEditMonthlyPaymentChange={touching("payment", setEditMonthlyPayment)}
            onEditMortgageTypeChange={touching("type", setEditMortgageType)}
            onEditTermMonthsChange={touching("term", setEditTermMonths)}
            onEditTermYearsChange={touching("term", setEditTermYears)}
            onOpenChange={(next) => {
              // The form stays as it was sent until the save settles, so it cannot be closed and
              // opened again under a save that then closes it or loses its place.
              if (!savingRef.current) {
                setIsEditing(next);
              }
            }}
            onSave={() => void handleSaveMortgageDetails()}
            onSelectAccount={selectAccount}
            saving={saving}
          />
        </Suspense>
      )}
      {/* Mounted on the first request only; it then opens on each new key. */}
      {addRequestKey > 0 && (
        <Suspense fallback={null}>
          <LazyAddEditAccountsDialog
            action={ACCOUNTS_ACTION}
            initialSubtype={isBtl || addBuyToLet ? "rental" : "home"}
            initialType="Mortgage"
            offersBuyToLet={offersBuyToLet(profile.enabledPages, profile.country)}
            openRequestKey={addRequestKey}
            partnerMode={partnerMode}
            showTrigger={false}
          />
        </Suspense>
      )}
    </>
  );

  // Someone with no mortgage on record may not have one, so the empty view assumes nothing.
  const { noAccount, assumesNoMortgage } = page;

  const header = (
    <>
      {/* The section intros on first visit, each while its switch is on: Home and mortgage,
          then Landlord and buy to let. The landlord intro's action adds a buy to let mortgage,
          on the buy to let tab when the page already holds one. */}
      <SectionIntro
        enabledPages={profile.enabledPages}
        introsSeen={profile.introsSeen}
        onAction={(section) => {
          if (section !== "landlord") {
            openAddMortgage();
            return;
          }
          if (hasBtl) {
            switchToCategory("btl");
          }
          openAddBuyToLet();
        }}
        onSeen={(introsSeen) => updateProfile({ introsSeen })}
        sections={ukRules ? MORTGAGE_PAGE_INTROS : MORTGAGE_PAGE_INTROS_OUTSIDE_UK}
      />
      <PageHeader
        titleAside={<PageHelp page="mortgage" />}
        actions={
          // Estimates work from UK lending and tax rules.
          usesUkRules(profile.country) ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void navigate("/app/mortgage-estimates")}
            >
              {MORTGAGE.estimates}
            </Button>
          ) : undefined
        }
        description={
          // The empty state carries the explanation, as on the debt page, so both empty pages
          // start at the same height.
          noAccount ? undefined : MORTGAGE.description
        }
        // The page icon, empty or filled in; the empty state has none, so one is in view.
        illustration="empty-accounts"
        title={MORTGAGE.title}
      />
      {showCategoryTabs ? (
        <Tabs
          aria-label={MORTGAGE.propertyType}
          items={[...CATEGORY_TABS]}
          value={propertyCategory}
          onValueChange={(value) => {
            if (isPropertyCategory(value)) {
              switchToCategory(value);
            }
          }}
        />
      ) : null}
    </>
  );

  // PARTIAL STATE (E16 PR 6): what is saved as at most two plain figures, and one prompt with one
  // button. No strip of "Not set", no empty cards and no scenario zone.
  if (!isComplete) {
    const known: Array<{ label: string; value: ReactNode }> = page.partialFigures.map((figure) =>
      figure.kind === "balance"
        ? { label: FIGURES.balance, value: <Money size="md" value={figure.value} /> }
        : figure.kind === "payment"
          ? { label: FIGURES.payment, value: <Money size="md" value={figure.value} /> }
          : figure.kind === "rate"
            ? {
                label: FIGURES.rate,
                value: (
                  <Num
                    fractionDigits={rateFractionDigits(figure.value)}
                    kind="percent"
                    size="md"
                    value={figure.value}
                  />
                ),
              }
            : { label: FIGURES.yearsLeft, value: formatYearsLeft(figure.value) },
    );
    const prompt = {
      title: partialPrompt(isBtl, missingMortgageDetails),
    };

    // EMPTY STATE: no mortgage account of the shown kind. Full width, with its illustration and
    // one button. Buy to let is never made up from older profile figures (HM-4).
    if (noAccount) {
      const empty = emptyWords(isBtl ? "btl" : assumesNoMortgage ? "none" : "noAccount");
      return (
        <PageBody className={pageRoot()}>
          {editDialog}
          <div className={partialStack()}>
            {header}
            <EmptyState
              action={<Button onClick={openAddMortgage}>{empty.action}</Button>}
              description={empty.description}
              id="mortgage-empty"
              title={empty.title}
            />
          </div>
        </PageBody>
      );
    }

    return (
      <PageBody className={pageRoot()}>
        {/* First child in both states, so switching state never remounts an open dialog. */}
        {editDialog}
        <div className={partialStack()}>
          {header}
          <section
            aria-labelledby="mortgage-prompt-title"
            className={promptBlock()}
            data-testid="mortgage-prompt"
            id="mortgage-prompt"
          >
            {known.length > 0 ? (
              <dl className={plainFigures()}>
                {known.map((figure) => (
                  <div className={plainFigure()} key={figure.label}>
                    <dt className={plainFigureLabel()}>{figure.label}</dt>
                    <dd className={plainFigureValue()}>{figure.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <div className={known.length > 0 ? promptDivider() : undefined}>
              <h2 className={promptTitle()} id="mortgage-prompt-title">
                {prompt.title}
              </h2>
              <div>
                <Button onClick={startEditing}>{ADD_DETAILS}</Button>
              </div>
              {saveMessage ? (
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
                <p className={promptStatus()} role="status">
                  {saveMessage}
                </p>
              ) : null}
            </div>
          </section>
        </div>
      </PageBody>
    );
  }

  // COMPLETE STATE (ruling D2: the hero is a saved fact, never an estimate). One code path: the
  // hero is the saved monthly payment when there is one, else the saved balance. The strip below
  // keeps to three: the other of those two, the rate and loan to value.
  const { heroSubline, heroIsPayment } = page;
  // The tab goes with its area and with the residential mortgages; the zone then falls back.
  const shownTool =
    scenarioTool === BESIDE_PENSION_TOOL.value && !offersBesidePension
      ? "overpayment"
      : scenarioTool;

  return (
    <PageBody className={pageRoot()}>
      {editDialog}
      <LiveRegion debounceMs={1000} message={mortgageHeadline} visuallyHidden />
      {header}

      <section
        aria-label={FIGURES.savedFigures}
        className={savedSection()}
        data-testid="mortgage-saved"
        id="mortgage-saved"
      >
        {heroIsPayment ? (
          <HeroFigure
            id="mortgage-hero"
            label={FIGURES.payment}
            subline={page.jointBalance ? `${FIGURES.jointPayment}. ${heroSubline}` : heroSubline}
            value={Math.round(storedPayment)}
            valueFormat={{ fractionDigits: 0 }}
          />
        ) : (
          <HeroFigure
            emptyAction={
              <Button size="sm" variant="ghost" onClick={startEditing}>
                {FIGURES.addBalance}
              </Button>
            }
            emptyPrompt={FIGURES.heroEmptyPrompt}
            id="mortgage-hero"
            label={FIGURES.balance}
            subline={jointBalanceNote ? `${heroSubline}. ${jointBalanceNote}` : heroSubline}
            value={loanAmount > 0 ? loanAmount : null}
          />
        )}
        <KpiStrip columns={3}>
          {heroIsPayment ? (
            <KpiCard
              label={FIGURES.balance}
              subtext={jointBalanceNote}
              value={loanAmount > 0 ? loanAmount : null}
              valueFormat={{ fractionDigits: 0 }}
            />
          ) : (
            <KpiCard
              emptyAction={
                <Button size="sm" variant="ghost" onClick={startEditing}>
                  {FIGURES.editDetails}
                </Button>
              }
              explain={isBtl ? FIGURES.paymentExplainBtl : FIGURES.paymentExplain}
              label={FIGURES.payment}
              subtext={FIGURES.estimate}
              value={knownMonthlyPayment === null ? null : Math.round(knownMonthlyPayment)}
              valueFormat={{ fractionDigits: 0 }}
            />
          )}
          <KpiCard
            label={FIGURES.rate}
            value={
              <Num
                fractionDigits={rateFractionDigits(interestRate)}
                kind="percent"
                size="kpi"
                value={interestRate}
              />
            }
          />
          <KpiCard
            emptyAction={
              homeFromAccounts ? (
                // The edit form asks which property the mortgage is on.
                <>
                  {isBtl ? FIGURES.ambiguousRental : FIGURES.ambiguousHome}
                  {propertyOptions.length > 0 ? (
                    <Button size="sm" variant="ghost" onClick={startEditing}>
                      {isBtl ? FIGURES.chooseRental : FIGURES.chooseHome}
                    </Button>
                  ) : null}
                </>
              ) : isBtl ? (
                // The edit form holds the property value, saved on the rental's account.
                <Button size="sm" variant="ghost" onClick={startEditing}>
                  {FIGURES.addPropertyValue}
                </Button>
              ) : (
                // The edit form holds the home's value too, as it does a rental's.
                <Button size="sm" variant="ghost" onClick={startEditing}>
                  {FIGURES.addHomeValue}
                </Button>
              )
            }
            explain={isBtl ? FIGURES.ltvExplainBtl : FIGURES.ltvExplain}
            label={FIGURES.ltv}
            value={
              page.loanToValue ? (
                <Num
                  fractionDigits={page.loanToValue.fractionDigits}
                  kind="percent"
                  size="kpi"
                  value={page.loanToValue.percent}
                />
              ) : null
            }
          />
        </KpiStrip>
      </section>

      <MortgageAlerts
        refinanceWarning={refinanceWarning}
        onModelRateChange={() => openScenarioTool("rate-change")}
      />

      {equityParts ? (
        <MortgageEquityBar
          isProperty={isBtl}
          parts={equityParts}
          isShare={(page.homeEquity?.homeSharePercent ?? 100) < 100}
          shareNote={equityBarShareNote(
            page.homeEquity?.homeSharePercent,
            page.homeEquity?.mortgageSharePercent,
          )}
        />
      ) : null}

      {balanceLine ? (
        <AccountLineChart domain="mortgage" id="mortgage-over-time" ranges={balanceLine} />
      ) : null}

      {isBtl ? (
        <BtlOverview
          properties={btlProperties}
          // Only while the mortgage is on no property: its edit form then adds one, linked and
          // let, as "Add the property value" does. A mortgage already on a property (even one
          // not marked as let) or with two candidates keeps Edit on Accounts.
          onAddProperty={page.propertyChoice.status === "none" ? startEditing : undefined}
          onManage={() => void navigate(ACCOUNTS_ROUTE)}
        />
      ) : null}

      <MortgageSummary
        accountName={
          selectedAccount ? String(selectedAccount.name ?? MORTGAGE.accountFallback) : null
        }
        // Not with two or more homes: one mortgage set against several would misstate it.
        homeEquity={equityParts ? null : page.homeEquity}
        lastUpdated={lastUpdated}
        mortgageType={mortgageType}
        propertyCategory={propertyCategory}
        remainingTerm={remainingTerm}
        saveMessage={saveMessage}
        onEdit={startEditing}
      />

      {recordedHistory ? <MortgageRecordedHistory history={recordedHistory} /> : null}

      {!isBtl ? (
        <PageSection
          description={COST.description}
          domain="mortgage"
          headingId="mortgage-cost-title"
          icon={Coins}
          id="mortgage-cost"
          title={COST.title}
        >
          <MortgageTracker
            interestRate={interestRate}
            loanAmount={loanAmount}
            mortgageType={mortgageType}
            remainingTerm={remainingTerm}
          />
          {/* The page's one notice, unless the balance line above has it: these estimates show before the what-if is opened. */}
          {noticeOnChart ? null : <ProjectionNotice />}
        </PageSection>
      ) : noticeOnChart ? null : (
        // The page's one notice: the payment above is an estimate, before the what-if is opened.
        <ProjectionNotice />
      )}

      <ScenarioZone
        announcement={scenarioAnnouncement}
        collapsible
        id={SCENARIO_ZONE_ID}
        isModified={scenario.isModified || (offersBesidePension && besidePension.isModified)}
        // The pension side works out tax, which the page's other tools do not.
        notice={<ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} />}
        // The page's notice is above, where it shows with the zone closed; the pension tool adds its
        // own, on its tax.
        showNotice={shownTool === BESIDE_PENSION_TOOL.value}
        open={scenarioOpen}
        intro={ZONE.intro}
        showLabel={ZONE.show}
        summary={
          scenarioAnnouncement ? zoneSummaryModified(scenarioAnnouncement) : ZONE_SUMMARY_SAVED
        }
        title={ZONE.title}
        onOpenChange={setScenarioOpen}
        onReset={resetTools}
      >
        <Tabs
          aria-label={ZONE.tools}
          items={
            offersBesidePension ? [...SCENARIO_TOOLS, BESIDE_PENSION_TOOL] : [...SCENARIO_TOOLS]
          }
          panelClassName={tabPanel()}
          panels={{
            overpayment: (
              <OverpaymentSimulator
                interestRate={scenarioValues.interestRate}
                loanAmount={scenarioValues.loanAmount}
                mortgageType={mortgageType}
                overpayment={scenarioValues.overpayment}
                remainingTerm={scenarioValues.remainingTerm}
                onOverpaymentChange={(value) => scenario.set("overpayment", value)}
              />
            ),
            "rate-change": (
              <RateChangeTool
                annualRatePct={scenarioValues.interestRate > 0 ? scenarioValues.interestRate : null}
                currentMonthlyPaymentGbp={scenarioMatchesSaved ? pagePayment : undefined}
                fixEndDate={isBtl ? null : selectedFixEndDate}
                loanGbp={scenarioValues.loanAmount > 0 ? scenarioValues.loanAmount : null}
                mode="saved-mortgage"
                mortgageType={mortgageType}
                termYears={scenarioValues.remainingTerm > 0 ? scenarioValues.remainingTerm : null}
              />
            ),
            "overpay-vs-save": (
              <Suspense fallback={null}>
                <LazyOverpayVsSaveCompare
                  interestRate={scenarioValues.interestRate}
                  loanAmount={scenarioValues.loanAmount}
                  mortgageType={mortgageType}
                  overpayment={scenarioValues.overpayment}
                  remainingTerm={scenarioValues.remainingTerm}
                  ukRules={ukRules}
                  onOverpaymentChange={(value) => scenario.set("overpayment", value)}
                />
              </Suspense>
            ),
            "beside-pension": offersBesidePension ? (
              <Suspense fallback={null}>
                <LazyMortgageBesidePension
                  inputs={besidePension.values}
                  interestRate={scenarioValues.interestRate}
                  loanAmount={scenarioValues.loanAmount}
                  mortgageType={mortgageType}
                  overpayment={scenarioValues.overpayment}
                  remainingTerm={scenarioValues.remainingTerm}
                  saved={besidePensionSaved}
                  today={today}
                  onInputChange={besidePension.set}
                  onOverpaymentChange={(value) => scenario.set("overpayment", value)}
                />
              </Suspense>
            ) : null,
          }}
          size="sm"
          value={shownTool}
          onValueChange={(value) => {
            if (isScenarioTool(value)) {
              setScenarioTool(value);
            }
          }}
        />
        <CollapsibleDrawer title={ZONE.startingFigures} variant="quiet">
          <MortgageScenarioInputs
            isEdited={scenario.isEdited}
            values={scenarioValues}
            onChange={(key, value) => scenario.set(key, value)}
          />
        </CollapsibleDrawer>
      </ScenarioZone>
    </PageBody>
  );
};

export default MortgageContainer;
