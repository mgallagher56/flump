import { categoryLabel, WIZARD } from "@flump/copy/budget";
import {
  BUDGET_ACCOUNT_LINK_CATEGORY,
  BUDGET_CHILDREN_CATEGORY,
  budgetRowMonthly,
  defaultIsEssential,
  isBudgetAccountLink,
} from "@flump/finance-engine";
import type { BudgetAccountLink, HousingPayment, PortfolioSnapshot } from "@flump/finance-engine";
import {
  buildWizardCommonEntryPayload,
  missingWizardCommonItems,
  getUkMonth,
  selectBudgetWizardTotals,
  selectWizardAccountChoices,
  wizardCommonItems,
  wizardCommonItemsInWords,
} from "@flump/finance-engine/budget";
import { fitBudgetName, MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import { CheckCircle2, Circle, PiggyBank, Plus, Rocket } from "@flump/icons/web";
import {
  Button,
  Card,
  ConfirmDialog,
  CurrencyInput,
  FormField,
  Icon,
  Money,
  ProgressBar,
  Switch,
  TextInput,
} from "@repo/ui";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { Link, useBlocker, useNavigate } from "react-router";
import { BackLink } from "~/components/navigation/BackLink/BackLink";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useScrollEdges } from "~/hooks/useScrollEdges";
import { useUkRules } from "~/hooks/useUkRules";
import type { BudgetEntry } from "~/types/budget";
import { ESSENTIAL_SPENDING_HINT, ESSENTIAL_SPENDING_LABEL } from "../../essentialSpending";
import { linkedSourceText } from "../../linkedEntries";
import type { LinkableAccount } from "../../linkedEntries";
import { ChildCosts } from "../ChildCosts/ChildCosts";
import { LeaveBudgetStepsDialog } from "../LeaveBudgetStepsDialog/LeaveBudgetStepsDialog";
import { WizardEntryRow } from "../WizardEntryRow/WizardEntryRow";
import {
  addActions,
  addButton,
  addPanel,
  addRow,
  callout,
  calloutText,
  choiceCard,
  choiceGrid,
  choiceText,
  choiceTitle,
  emptyNote,
  entryList,
  essentialNote,
  navRight,
  navRow,
  pointIcon,
  pointList,
  pointRow,
  stepBody,
  stepCard,
  stepContent,
  stepDescription,
  stepItem,
  stepList,
  stepScroll,
  stepTitle,
  summaryNote,
  summaryRow,
  summaryRows,
  tipBox,
  tipLink,
  wizardRoot,
} from "./BudgetSetupWizard.styles";

export interface BudgetSetupWizardProps {
  entries: Array<BudgetEntry>;
  onUpdateEntry: (id: string, update: Partial<BudgetEntry>) => Promise<void>;
  onAddEntry: (
    entry: Omit<BudgetEntry, "id" | "userId" | "createdAt" | "updatedAt">,
  ) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onComplete: () => void;
  onCancel: () => void;
  /** Pre-filled monthly take-home from user profile */
  monthlyTakeHome: number | null;
  /**
   * The engine's line about the take-home: why there is none (the year's rates for this person
   * are not published), or what it leaves out (a student loan plan with no published threshold).
   * Shown as one quiet line on the income step. Null when there is nothing to say.
   */
  takeHomeNotice?: string | null;
  /**
   * The saved housing payment (the picture's `housingPayment`, already the person's own share), or null
   * when none is saved. The totals resolve linked and engine-added lines with it, as the page does.
   */
  housingPayment?: HousingPayment | null;
  /**
   * The person's accounts (the page's snapshot), so savings and debt lines linked to an account
   * resolve as the page resolves them, and the Savings and Bills steps can add a line linked to an
   * account in place of a typed copy (audit slice 5).
   */
  accounts?: Pick<PortfolioSnapshot, "getResolvedAccounts"> | null;
  /**
   * "setup" (the default) is the first run: welcome, example figures, then each section. "edit"
   * changes a saved budget: it starts at Income with the saved entries and skips the first two.
   * "add" adds common entries to a budget that already has some (after onboarding, say): it skips
   * the welcome, offers only the common entries the budget does not have, keeps every saved entry
   * as it is, then goes through each section.
   */
  mode?: "setup" | "edit" | "add";
}

type WizardStep =
  | "welcome"
  | "defaults"
  | "income"
  | "housing"
  | "bills"
  | "expenses"
  | "savings"
  | "summary";
const STEPS: Array<WizardStep> = [
  "welcome",
  "defaults",
  "income",
  "housing",
  "bills",
  "expenses",
  "savings",
  "summary",
];

/** Editing a saved budget skips the welcome and the example figures. */
const EDIT_STEPS: Array<WizardStep> = STEPS.filter(
  (step) => step !== "welcome" && step !== "defaults",
);

/** Adding to a saved budget skips the welcome and starts at the common entries. */
const ADD_STEPS: Array<WizardStep> = STEPS.filter((step) => step !== "welcome");

const ADD_TITLE = WIZARD.addTitle;
const ADD_DESCRIPTION = WIZARD.addDescription;

const STEP_LABELS: Record<WizardStep, string> = {
  welcome: "Welcome",
  defaults: "Defaults",
  income: "Income",
  housing: "Housing",
  bills: "Bills",
  expenses: "Expenses",
  savings: "Savings",
  summary: "Summary",
};

const STEP_TITLES: Record<WizardStep, string> = {
  welcome: WIZARD.welcomeTitle,
  defaults: WIZARD.defaultsTitle,
  income: "Income",
  housing: "Housing",
  bills: "Bills",
  expenses: "Expenses",
  savings: "Savings",
  summary: "Your budget at a glance",
};

const STEP_DESCRIPTIONS: Record<WizardStep, string> = {
  welcome: WIZARD.welcomeDescription,
  defaults: WIZARD.defaultsDescription,
  income: "Enter your take-home pay and any other income sources.",
  housing: "Rent, mortgage, insurance and other home costs.",
  bills: "Gas, electricity, water, council tax and broadband.",
  expenses: "Subscriptions, phone, gym and everyday costs.",
  savings: "How much you set aside each month.",
  summary: "Review your budget before finishing.",
};

/** The bills step where council tax does not exist. */
const BILLS_DESCRIPTION_OUTSIDE_UK = "Gas, electricity, water and broadband.";

const ADD_PLACEHOLDERS: Partial<Record<WizardStep, string>> = {
  income: "For example, freelance work",
  housing: "For example, service charge",
  bills: "For example, TV licence",
  savings: "For example, holiday fund",
  expenses: "For example, gym",
};

/** Scrolls an element just into view; a browser without layout (a test DOM) has no scrollIntoView. */
const bringIntoView = (el: Element | null) => {
  if (el && typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ block: "nearest" });
  }
};

/** The steps whose rows can be essential or flexible: each says once what that means. */
const SPENDING_STEPS: ReadonlySet<WizardStep> = new Set([
  "housing",
  "bills",
  "expenses",
  "savings",
]);

const WELCOME_POINTS = WIZARD.welcomePoints;

export const BudgetSetupWizard: FC<BudgetSetupWizardProps> = ({
  entries,
  onUpdateEntry,
  onAddEntry,
  onDeleteEntry,
  onComplete,
  onCancel,
  monthlyTakeHome,
  takeHomeNotice = null,
  housingPayment = null,
  accounts = null,
  mode = "setup",
}) => {
  const { formatCurrency } = useFormatCurrency();
  const ukRules = useUkRules();
  const isEdit = mode === "edit";
  const isAdd = mode === "add";
  const steps = isEdit ? EDIT_STEPS : isAdd ? ADD_STEPS : STEPS;
  const [currentStep, setCurrentStep] = useState<WizardStep>(steps[0] ?? "welcome");
  const [localUpdates, setLocalUpdates] = useState<Record<string, Partial<BudgetEntry>>>({});
  const [saving, setSaving] = useState(false);
  const [month] = useState(() => getUkMonth(new Date()));
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAmount, setNewAmount] = useState<number | null>(null);
  const [newIsEssential, setNewIsEssential] = useState(true);
  const [adding, setAdding] = useState(false);

  // The step card keeps one height and scrolls inside (BudgetSetupWizard.styles `stepCard`).
  const scrollRef = useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(scrollRef);

  // Each step starts at its top: the scroll box is the same element from step to step.
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [currentStep]);

  // A row that arrives (typed or from an account) and the add form, once open, come into view.
  // "nearest" moves only as far as needed; no smooth scroll, so there is nothing to reduce.
  const seenIds = useRef(new Set(entries.map((entry) => entry.id)));
  useEffect(() => {
    const added = entries.find((entry) => !seenIds.current.has(entry.id));
    seenIds.current = new Set(entries.map((entry) => entry.id));
    if (added) {
      bringIntoView(
        scrollRef.current?.querySelector(`[data-entry-id="${CSS.escape(added.id)}"]`) ?? null,
      );
    }
  }, [entries]);
  const addPanelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isAdding) {
      bringIntoView(addPanelRef.current);
    }
  }, [isAdding]);

  const resetAddForm = () => {
    setIsAdding(false);
    setNewName("");
    setNewAmount(null);
    setNewIsEssential(true);
  };

  /** The add form's entry as typed, saved by "Add entry" and by "Save and leave". */
  const typedNewEntry = () => {
    const isIncome = currentStep === "income";
    return {
      category: currentStep,
      name: newName.trim(),
      amount: newAmount ?? 0,
      frequency: "monthly" as const,
      isIncome,
      isPrimaryIncome: false,
      isEssential: isIncome ? true : newIsEssential,
      notes: null,
      isDefault: false,
    };
  };

  const handleAddItem = async () => {
    // Enter in a field while the add saves would send it twice.
    if (!newName.trim() || adding) {
      return;
    }
    setAdding(true);
    try {
      await onAddEntry(typedNewEntry());
      resetAddForm();
    } catch (error) {
      console.error("Failed to add entry in wizard:", error);
    } finally {
      setAdding(false);
    }
  };

  const handleDeleteItem = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteEntry(id);
      setLocalUpdates((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (error) {
      console.error("Failed to delete entry in wizard:", error);
    } finally {
      setDeletingId(null);
    }
  };

  const pendingDeleteEntry = pendingDeleteId
    ? entries.find((entry) => entry.id === pendingDeleteId)
    : undefined;

  const stepIndex = steps.indexOf(currentStep);
  const isFirst = stepIndex === 0;
  const isLast = currentStep === "summary";

  const localUpdate = (id: string, update: Partial<BudgetEntry>) => {
    setLocalUpdates((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? {}), ...update },
    }));
  };

  const getEffectiveEntry = (entry: BudgetEntry): BudgetEntry => ({
    ...entry,
    ...(localUpdates[entry.id] ?? {}),
  });

  const getCategoryEntries = (cat: BudgetEntry["category"]) =>
    entries.filter((e) => e.category === cat).map(getEffectiveEntry);

  const saveAllAndProceed = async () => {
    resetAddForm();
    setSaving(true);
    try {
      const updateEntries = Object.entries(localUpdates);
      if (updateEntries.length > 0) {
        await Promise.all(updateEntries.map(([id, update]) => onUpdateEntry(id, update)));
        setLocalUpdates({});
      }
      const next = steps[stepIndex + 1];
      if (next) {
        setCurrentStep(next);
      }
    } catch (error) {
      console.error("Failed to save budget entries during wizard step:", error);
      // Advance even if saving failed so the wizard is not stuck.
      const next = steps[stepIndex + 1];
      if (next) {
        setCurrentStep(next);
      }
    } finally {
      setSaving(false);
    }
  };

  // Typed but not saved: amounts and Essential changes wait for Next (Back keeps them, so they
  // may be on another step), and a new entry waits for "Add entry". A new entry needs a name to be
  // saved, so an amount alone in the add form is not something to keep.
  const hasNewEntryTyped = isAdding && newName.trim() !== "";
  const hasUnsaved = Object.keys(localUpdates).length > 0 || hasNewEntryTyped;

  // Leaving with something unsaved asks first (owner card, 10 December 2026), whichever way the
  // person leaves: "Back to budget", Cancel, a menu link or the browser's Back. The wizard is shown
  // in place on the Budget page, so its own exit is not a navigation and is asked here directly.
  //
  // A blocked navigation is not held open while the dialog shows: each save revalidates the page,
  // and a revalidation sets every blocker back to unblocked, so a held blocker could be gone by the
  // time "Save and leave" finished and `proceed()` would throw. Instead the place they were going
  // is kept, the blocker is reset at once, and leaving navigates there with the block let through.
  const navigate = useNavigate();
  const lettingThrough = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !lettingThrough.current &&
      hasUnsaved &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );
  const [exitAsked, setExitAsked] = useState(false);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const [leaveSaving, setLeaveSaving] = useState(false);
  const [leaveFailed, setLeaveFailed] = useState(false);
  const savingToLeave = useRef(false);
  const leaveOpen = exitAsked || leaveTo !== null;

  // The place a blocked navigation was going is kept as the render sees it (React's "adjust state
  // while rendering"), and the blocker itself is freed once the render is committed.
  if (blocker.state === "blocked" && leaveTo === null) {
    const { pathname, search, hash } = blocker.location;
    setLeaveFailed(false);
    setLeaveTo(`${pathname}${search}${hash}`);
  }
  useEffect(() => {
    if (blocker.state === "blocked") {
      blocker.reset();
    }
  }, [blocker]);

  // Closing or reloading the tab cannot show the dialog; the browser asks its own question.
  useEffect(() => {
    if (!hasUnsaved) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);

  const requestExit = () => {
    if (hasUnsaved) {
      setLeaveFailed(false);
      setExitAsked(true);
      return;
    }
    onCancel();
  };

  const stay = () => {
    setExitAsked(false);
    setLeaveTo(null);
    setLeaveFailed(false);
  };

  const leave = () => {
    const to = leaveTo;
    stay();
    if (to === null) {
      onCancel();
      return;
    }
    lettingThrough.current = true;
    void Promise.resolve(navigate(to)).finally(() => {
      lettingThrough.current = false;
    });
  };

  const saveAndLeave = async () => {
    // A ref, not the `leaveSaving` state this render captured, so a double press saves once.
    if (savingToLeave.current) {
      return;
    }
    savingToLeave.current = true;
    setLeaveSaving(true);
    setLeaveFailed(false);
    try {
      await Promise.all(
        Object.entries(localUpdates).map(([id, update]) => onUpdateEntry(id, update)),
      );
      setLocalUpdates({});
      if (hasNewEntryTyped) {
        await onAddEntry(typedNewEntry());
        resetAddForm();
      }
    } catch (error) {
      console.error("Failed to save budget entries before leaving the wizard:", error);
      setLeaveFailed(true);
      return;
    } finally {
      savingToLeave.current = false;
      setLeaveSaving(false);
    }
    leave();
  };

  const goBack = () => {
    resetAddForm();
    const prev = steps[stepIndex - 1];
    if (prev) {
      setCurrentStep(prev);
    }
  };

  // Idempotent: a common entry the budget already has, under the same or a synonym name (from an
  // earlier click, old seed rows, or the page's "Add common entries"), is never added again. The
  // ref, not the `saving` state captured by this render, stops a double click adding twice.
  const applyingDefaults = useRef(false);
  const applyDefaults = async () => {
    if (applyingDefaults.current) {
      return;
    }
    applyingDefaults.current = true;
    setSaving(true);
    try {
      for (const item of missingWizardCommonItems(entries, ukRules)) {
        await onAddEntry(buildWizardCommonEntryPayload(item, housingPayment, entries));
      }
      void saveAllAndProceed();
    } catch (error) {
      console.error(error);
    } finally {
      applyingDefaults.current = false;
      setSaving(false);
    }
  };

  const allEffective = entries.map(getEffectiveEntry);
  const { resolvedRows, takeHomeLinked, takeHomeInBudget, totalIncome, totalExpenses, surplus } =
    selectBudgetWizardTotals(allEffective, {
      monthlyTakeHome,
      housingPayment,
      accounts,
      month,
    });

  const stepLabel = STEP_LABELS[currentStep];

  // Accounts a line can read, named for the linked lines' source text.
  const resolvedAccounts = accounts?.getResolvedAccounts() ?? [];
  const linkableAccounts: Array<LinkableAccount> = resolvedAccounts.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.rawType,
  }));

  /** What a linked entry shows in place of its stored £0: the resolved figure and its source. */
  const linkedFor = (entry: BudgetEntry): { value: number | null; source: string } | undefined => {
    if (!entry.linkKind) {
      return undefined;
    }
    const line = resolvedRows.find((r) => r.linked && r.linkedRowId === entry.id);
    if (!line) {
      return undefined;
    }
    const source = isBudgetAccountLink(line.linked)
      ? (linkedSourceText(line, linkableAccounts) ?? "")
      : line.linked === "take_home"
        ? ukRules
          ? "From your salary in Profile"
          : "From your take-home pay in Profile"
        : "From your housing details";
    return { value: line.notSet ? null : budgetRowMonthly(line), source };
  };

  // Accounts with a saved monthly amount that no entry is linked to yet: each can be added as a
  // linked line, so the budget follows the account instead of holding a typed copy.
  const accountChoices = (link: BudgetAccountLink) =>
    selectWizardAccountChoices(link, accounts, entries);
  const [addingAccount, setAddingAccount] = useState<string | null>(null);
  const addAccountLine = async (link: BudgetAccountLink, account: { id: string; name: string }) => {
    if (addingAccount) {
      return;
    }
    setAddingAccount(account.id);
    try {
      await onAddEntry({
        category: BUDGET_ACCOUNT_LINK_CATEGORY[link],
        name: fitBudgetName(account.name),
        amount: 0,
        frequency: "monthly",
        isIncome: false,
        isPrimaryIncome: false,
        // A debt payment is essential; a saving starts flexible (owner item 28).
        isEssential: link === "debt",
        notes: null,
        isDefault: false,
        linkKind: link,
        linkAccountId: account.id,
      });
    } catch (error) {
      console.error("Failed to add a linked line in wizard:", error);
    } finally {
      setAddingAccount(null);
    }
  };

  const renderAccountChoices = (link: BudgetAccountLink) => {
    const choices = accountChoices(link);
    if (choices.length === 0) {
      return null;
    }
    return (
      <div
        className={callout()}
        data-testid={`wizard-account-lines-${link}`}
        id={`wizard-account-lines-${link}`}
      >
        <p className={calloutText()}>
          {link === "savings"
            ? "Savings accounts with a monthly saving. Add one and its line follows the account."
            : "Cards and loans with a monthly payment. Add one and its line follows the account."}
        </p>
        <div className={addActions()}>
          {choices.map((account) => (
            <Button
              key={account.id}
              disabled={addingAccount !== null}
              pending={addingAccount === account.id}
              size="sm"
              type="button"
              variant="outline"
              onClick={() => void addAccountLine(link, account)}
            >
              <Icon icon={Plus} size="sm" stamp="small" />
              Add {account.name}, {formatCurrency(account.monthly, { maximumFractionDigits: 0 })} a
              month
            </Button>
          ))}
        </div>
      </div>
    );
  };

  const renderAddSection = () => {
    if (!isAdding) {
      return (
        <Button
          className={addButton()}
          variant="outline"
          onClick={() => {
            setIsAdding(true);
            setNewName("");
            setNewAmount(null);
            // Everyday expenses and savings start not essential (owner item 28).
            setNewIsEssential(currentStep !== "expenses" && defaultIsEssential(currentStep));
          }}
        >
          <Icon icon={Plus} size="sm" />
          Add {stepLabel.toLowerCase()} entry
        </Button>
      );
    }
    // While the add saves, the form is locked: the save sends what was there when Add was pressed,
    // and the form then clears, so a change made after that was lost. Text fields go read only
    // rather than disabled, so a field pressed Enter in keeps focus.
    return (
      <div ref={addPanelRef} className={addPanel()}>
        <div className={addRow()}>
          <FormField label="Name">
            {(field) => (
              <TextInput
                id={field.id}
                maxLength={MAX_BUDGET_NAME_LENGTH}
                placeholder={ADD_PLACEHOLDERS[currentStep]}
                readOnly={adding}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void handleAddItem();
                  }
                  if (e.key === "Escape" && !adding) {
                    resetAddForm();
                  }
                }}
              />
            )}
          </FormField>
          <FormField label="Amount a month">
            {(field) => (
              <CurrencyInput
                id={field.id}
                placeholder="0"
                readOnly={adding}
                value={newAmount}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void handleAddItem();
                  }
                  if (e.key === "Escape" && !adding) {
                    resetAddForm();
                  }
                }}
                onValueChange={setNewAmount}
              />
            )}
          </FormField>
        </div>
        {currentStep !== "income" && (
          <Switch
            checked={newIsEssential}
            disabled={adding}
            hint={ESSENTIAL_SPENDING_HINT}
            id="budget-essential-expense-switch"
            label={ESSENTIAL_SPENDING_LABEL}
            onChange={(e) => setNewIsEssential(e.target.checked)}
          />
        )}
        <div className={addActions()}>
          <Button disabled={adding} type="button" variant="ghost" onClick={resetAddForm}>
            {WIZARD.cancel}
          </Button>
          <Button
            // Pending, not disabled, while it saves, so keyboard focus never drops to the page.
            disabled={!newName.trim()}
            pending={adding}
            type="button"
            onClick={() => void handleAddItem()}
          >
            {adding ? "Adding…" : "Add entry"}
          </Button>
        </div>
      </div>
    );
  };

  const renderEntries = (category: string, emptyText: string) => {
    const rows = getCategoryEntries(category);
    return (
      <div className={entryList()}>
        {rows.map((e) => (
          <WizardEntryRow
            key={e.id}
            deleting={deletingId === e.id}
            entry={e}
            linked={linkedFor(e)}
            month={month}
            onDelete={setPendingDeleteId}
            onUpdate={localUpdate}
          />
        ))}
        {rows.length === 0 && <p className={emptyNote()}>{emptyText}</p>}
      </div>
    );
  };

  const missingCommon = missingWizardCommonItems(entries, ukRules);
  const headingTitle = isAdd && currentStep === "defaults" ? ADD_TITLE : STEP_TITLES[currentStep];
  const headingDescription =
    isAdd && currentStep === "defaults"
      ? ADD_DESCRIPTION
      : currentStep === "bills" && !ukRules
        ? BILLS_DESCRIPTION_OUTSIDE_UK
        : STEP_DESCRIPTIONS[currentStep];

  return (
    <div className={wizardRoot()}>
      <BackLink
        data-testid="wizard-back-to-budget"
        id="wizard-back-to-budget"
        onClick={requestExit}
      >
        {WIZARD.backToBudget}
      </BackLink>
      <ProgressBar
        label={isEdit ? "Edit your budget" : isAdd ? ADD_TITLE : WIZARD.setupLabel}
        valueDisplay={WIZARD.stepOf(stepIndex + 1, steps.length)}
        value={stepIndex}
        max={steps.length - 1}
        height={6}
      />
      <ol aria-label="Budget steps" className={stepList()}>
        {steps
          .filter((s) => s !== "welcome")
          .map((step) => {
            const actualIndex = steps.indexOf(step);
            const state =
              currentStep === step ? "current" : stepIndex > actualIndex ? "done" : "todo";
            return (
              <li
                key={step}
                aria-current={state === "current" ? "step" : undefined}
                className={stepItem({ state })}
              >
                <Icon icon={state === "done" ? CheckCircle2 : Circle} size="sm" />
                {STEP_LABELS[step]}
              </li>
            );
          })}
      </ol>

      <Card className={stepCard()} grain="standard" padding="none">
        <div
          ref={scrollRef}
          className={stepScroll()}
          data-more-above={edges.moreAbove}
          data-more-below={edges.moreBelow}
          id="wizard-step-scroll"
          // A box that scrolls is reachable by keyboard, named for its step (WCAG 2.1.1).
          {...(edges.overflows ? { role: "region", "aria-label": headingTitle, tabIndex: 0 } : {})}
        >
          <div className={stepBody()}>
            <div>
              <h2 className={stepTitle()}>{headingTitle}</h2>
              <p className={stepDescription()}>{headingDescription}</p>
              {SPENDING_STEPS.has(currentStep) && (
                <p className={essentialNote()}>{ESSENTIAL_SPENDING_HINT}</p>
              )}
            </div>

            {currentStep === "welcome" && (
              <ul className={pointList()}>
                {WELCOME_POINTS.map((point) => (
                  <li key={point} className={pointRow()}>
                    <span className={pointIcon()}>
                      <Icon icon={Check} size="sm" />
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
            )}

            {currentStep === "defaults" && isAdd && (
              <div className={choiceCard({ featured: true })}>
                <ul aria-label={WIZARD.commonItemsLabel} className={pointList()}>
                  {wizardCommonItems(ukRules).map((item) => {
                    const has = !missingCommon.includes(item);
                    return (
                      <li key={item.label} className={pointRow()}>
                        <span className={pointIcon()}>
                          <Icon icon={has ? Check : Plus} size="sm" />
                        </span>
                        {item.label}
                        {has ? WIZARD.alreadyIn : ""}
                      </li>
                    );
                  })}
                </ul>
                {missingCommon.length > 0 ? (
                  <>
                    <p className={choiceText()}>{WIZARD.addHint}</p>
                    <Button disabled={saving} type="button" onClick={() => void applyDefaults()}>
                      <Icon icon={Plus} size="sm" />
                      {saving
                        ? WIZARD.adding
                        : missingCommon.length === 1
                          ? WIZARD.addOne
                          : WIZARD.addMany}
                    </Button>
                  </>
                ) : (
                  <p className={choiceText()}>Your budget already has all of these.</p>
                )}
              </div>
            )}

            {currentStep === "defaults" && !isAdd && (
              <div className={choiceGrid()}>
                <div className={choiceCard({ featured: true })}>
                  <div>
                    <h3 className={choiceTitle()}>{WIZARD.commonTitle}</h3>
                    <p className={choiceText()}>
                      {WIZARD.commonBody(wizardCommonItemsInWords(ukRules))}
                    </p>
                  </div>
                  <Button disabled={saving} type="button" onClick={() => void applyDefaults()}>
                    <Icon icon={Rocket} size="sm" />
                    {saving ? WIZARD.adding : WIZARD.addCommon}
                  </Button>
                </div>
                <div className={choiceCard()}>
                  <div>
                    <h3 className={choiceTitle()}>{WIZARD.blankTitle}</h3>
                    <p className={choiceText()}>{WIZARD.blankBody}</p>
                  </div>
                  <Button type="button" variant="outline" onClick={() => void saveAllAndProceed()}>
                    {WIZARD.startBlank}
                  </Button>
                </div>
              </div>
            )}

            {currentStep === "income" && (
              <div className={stepContent()}>
                {monthlyTakeHome ? (
                  // One stored value (owner item 7): the profile's salary. The budget reads the
                  // take-home worked out from it, so nothing is copied here.
                  <div
                    className={callout()}
                    data-testid="wizard-linked-take-home"
                    id="wizard-linked-take-home"
                  >
                    <p className={calloutText()}>
                      {takeHomeInBudget ? (
                        <>
                          Your take-home pay of{" "}
                          <strong>{formatCurrency(Math.abs(monthlyTakeHome))}</strong> a month is in
                          your budget, {ukRules ? "worked out from your salary in" : "as saved in"}{" "}
                          <Link className={tipLink()} to="/app/profile">
                            Profile
                          </Link>
                          .{" "}
                          {takeHomeLinked
                            ? "Income entries you add count beside it."
                            : "If you add income entries of your own, you choose whether to keep it too."}
                        </>
                      ) : (
                        <>
                          Your take-home pay of{" "}
                          <strong>{formatCurrency(Math.abs(monthlyTakeHome))}</strong> from{" "}
                          <Link className={tipLink()} to="/app/profile">
                            Profile
                          </Link>{" "}
                          is not in this budget yet. You can add it, or use it for one of your
                          entries, when you edit your budget.
                        </>
                      )}
                      {takeHomeNotice ? ` ${takeHomeNotice}` : null}
                    </p>
                  </div>
                ) : takeHomeNotice ? (
                  <div
                    className={callout()}
                    data-testid="wizard-take-home-notice"
                    id="wizard-take-home-notice"
                  >
                    <p className={calloutText()}>{takeHomeNotice}</p>
                  </div>
                ) : null}
                {renderEntries("income", "No income yet. Add your salary or other earnings below.")}
                {renderAddSection()}
              </div>
            )}

            {(currentStep === "housing" ||
              currentStep === "bills" ||
              currentStep === "expenses" ||
              currentStep === "savings") && (
              <div className={stepContent()}>
                {renderEntries(currentStep, "Nothing here yet. Add an entry below.")}
                {currentStep === "savings" && renderAccountChoices("savings")}
                {/* Debt payments sit with the bills: the lines linked to a card or loan, then the
                  cards and loans that can still be added. */}
                {currentStep === "bills" && (
                  <>
                    {getCategoryEntries(BUDGET_ACCOUNT_LINK_CATEGORY.debt).length > 0 &&
                      renderEntries(BUDGET_ACCOUNT_LINK_CATEGORY.debt, "")}
                    {renderAccountChoices("debt")}
                  </>
                )}
                {/* The costs for children sit with the expenses, so the amount of one just added is
                  filled in here. */}
                {currentStep === "expenses" && (
                  <>
                    {getCategoryEntries(BUDGET_CHILDREN_CATEGORY).length > 0 && (
                      <>
                        <h3 className={choiceTitle()}>{categoryLabel(BUDGET_CHILDREN_CATEGORY)}</h3>
                        {renderEntries(BUDGET_CHILDREN_CATEGORY, "")}
                      </>
                    )}
                    <ChildCosts entries={entries} onAdd={onAddEntry} />
                  </>
                )}
                {renderAddSection()}
                {currentStep === "savings" && (
                  <div className={tipBox()}>
                    <Icon icon={PiggyBank} size="md" />
                    <span>
                      Savings accounts, their interest rates and growth are on the{" "}
                      <Link className={tipLink()} to="/app/savings">
                        savings page
                      </Link>
                      .
                    </span>
                  </div>
                )}
              </div>
            )}

            {currentStep === "summary" && (
              <div className={summaryRows()}>
                <div className={summaryRow()}>
                  <span>Total income</span>
                  <span>
                    <Money size="md" value={totalIncome} /> a month
                  </span>
                </div>
                <div className={summaryRow()}>
                  <span>Total spending</span>
                  <span>
                    <Money size="md" value={totalExpenses} /> a month
                  </span>
                </div>
                <div className={summaryRow()}>
                  <span>
                    {surplus === null || surplus >= 0 ? "Left over each month" : "Short each month"}
                  </span>
                  <span>
                    <Money size="lg" value={surplus === null ? null : Math.abs(surplus)} /> a month
                  </span>
                </div>
                <p className={summaryNote()}>
                  You can edit each entry on the budget page. Your changes are saved as you move
                  through each step.
                </p>
              </div>
            )}
          </div>
        </div>
      </Card>

      <div className={navRow()}>
        <Button type="button" variant="outline" onClick={isFirst ? requestExit : goBack}>
          {isFirst ? (
            WIZARD.cancel
          ) : (
            <>
              <Icon icon={ArrowLeft} size="sm" />
              {WIZARD.back}
            </>
          )}
        </Button>
        <div className={navRight()}>
          <Button disabled={saving} type="button" onClick={isLast ? onComplete : saveAllAndProceed}>
            {saving ? (
              "Saving"
            ) : isLast ? (
              <>
                <Icon icon={CheckCircle2} size="sm" />
                {isAdd ? "Done" : isEdit ? "Finish editing" : "Finish setup"}
              </>
            ) : (
              <>
                {WIZARD.next}
                <Icon icon={ArrowRight} size="sm" />
              </>
            )}
          </Button>
        </div>
      </div>

      <LeaveBudgetStepsDialog
        failed={leaveFailed}
        open={leaveOpen}
        saving={leaveSaving}
        onDiscard={leave}
        onSave={() => void saveAndLeave()}
        onStay={stay}
      />

      <ConfirmDialog
        scope="single"
        confirmLabel="Delete entry"
        description="This entry will be deleted from your budget. This cannot be undone."
        open={pendingDeleteEntry !== undefined}
        title={`Delete ${pendingDeleteEntry?.name ?? "entry"}?`}
        tone="danger"
        onConfirm={() => {
          if (!pendingDeleteId) {
            return;
          }
          const id = pendingDeleteId;
          setPendingDeleteId(null);
          void handleDeleteItem(id);
        }}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDeleteId(null);
          }
        }}
      />
    </div>
  );
};
