import { ACCOUNT_LINK, addToLabel, deleteTitle, EDITOR, perFrequency } from "@flump/copy/budget";
import { ONCE_OPTION } from "@flump/copy/budgetBills";
import {
  accountLineSource,
  ADD_CATEGORY,
  housingLineSource,
  inPlaceOf,
  linkEntryTo,
  mortgageLineSource,
  removeCategory,
  takeHomeLineSource,
  TYPE_OWN_FIGURE,
  usesSavedFigure,
} from "@flump/copy/budgetEdit";
import type { LinkedLineSource } from "@flump/copy/budgetEdit";
import { PAYMENT_DAY } from "@flump/copy/budgetPayments";
import {
  applyBudgetEntryShare,
  BUDGET_ACCOUNT_LINK_CATEGORY,
  NO_BUDGET_DATES,
  budgetAmountInMonth,
  budgetAmountUpdate,
  budgetFrequencyChoice,
  INCOME_CATEGORY as INCOME,
  isBudgetAccountLink,
  isIncomeEntry,
  linkedBudgetEntry,
  oneOffDraftFor,
  repeatingLineUpdate,
  takesBudgetPaymentDay,
} from "@flump/finance-engine";
import type { BudgetAccountLinkOffer, BudgetLinkOffer, BudgetMonth } from "@flump/finance-engine";
import { getUkMonth } from "@flump/finance-engine/budget";
import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import { Plus, Trash2 } from "@flump/icons/web";
import {
  Button,
  Card,
  ConfirmDialog,
  CurrencyInput,
  Icon,
  Money,
  Select,
  Switch,
  TextInput,
  useOptionalToast,
} from "@repo/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FC, FormEvent } from "react";
import { Link } from "react-router";
import type { HousingTenure } from "~/features/housing/components/HousingDetails/HousingDetails";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useUkRules } from "~/hooks/useUkRules";
import { getCategoryLabel } from "~/types/budget";
import type { BudgetEntry } from "~/types/budget";
import { optionValue } from "~/utils/optionValue";
import { defaultEssential } from "../../defaultEssential";
import { ESSENTIAL_SPENDING_HINT } from "../../essentialSpending";
import { isNotSetEntry, linkedAccountFor, notSetActionFor } from "../../linkedEntries";
import type { LinkableAccount } from "../../linkedEntries";
import { rankCategories } from "../BudgetCategoryList/BudgetCategoryList";
import { BudgetOneOffDialog } from "../BudgetOneOffDialog/BudgetOneOffDialog";
import { ChildCosts } from "../ChildCosts/ChildCosts";
import { EntryDates } from "../EntryDates/EntryDates";
import type { EntryWhen } from "../EntryDates/EntryDates";
import { EntryOwnershipField } from "../EntryOwnershipField/EntryOwnershipField";
import {
  addActions,
  addRow,
  amountField,
  budgetEditor,
  editorSection,
  entryRow,
  essentialField,
  figure,
  frequencyField,
  linkedAmount,
  linkedName,
  ownershipCell,
  removeCell,
  rowControls,
  sourceLine,
  sourceLink,
} from "./BudgetEditor.styles";

type NewBudgetEntry = Omit<BudgetEntry, "id" | "userId" | "createdAt" | "updatedAt">;

export interface BudgetEditorProps {
  /** Every saved entry. Income entries (category "income" or `isIncome`) show under "Money in". */
  entries: Array<BudgetEntry>;
  /** The page's categories in order; "income" is shown first as "Money in" whatever its place. */
  categories: Array<string>;
  /**
   * Saves a new entry. Rejects on failure (the page shows the error). `replacesLinkedLine` marks a
   * figure typed over a linked line: it stands in for that line, so the page must not also keep
   * the line.
   */
  onAdd: (entry: NewBudgetEntry, options?: { replacesLinkedLine?: boolean }) => Promise<void>;
  /** Saves a change to one entry. Rejects on failure (the page shows the error). */
  onUpdate: (id: string, update: Partial<BudgetEntry>) => Promise<void>;
  /** Deletes one entry. Resolves `false` (or rejects) when the delete failed. */
  onDelete: (id: string) => Promise<boolean | undefined>;
  /** Opens the add-category dialog. Shown as one button at the foot. */
  onAddCategory?: () => void;
  /** Removes a custom category. Offered only on custom categories with no entries left. */
  onDeleteCategory?: (category: string) => void;
  /** Categories that can be removed (the custom ones). */
  removableCategories?: Array<string>;
  /**
   * Rows the engine adds from saved details (owner items 7 and 33b): take-home pay from the
   * profile's salary, the rent or mortgage payment from the housing details. Shown in their
   * sections with where the figure comes from; never stored as budget rows.
   */
  linkedEntries?: Array<BudgetEntry>;
  /** Saved rows a linked row stands in for. Not counted anywhere, so not listed. */
  shadowedIds?: Array<string>;
  /**
   * Saved figures not in the budget yet (an income or housing row of the person's own is already
   * there): each listed row gets a button that replaces it with the saved figure. The page's
   * notice offers to add the figure as its own entry instead. The page passes them only once the
   * person chose to replace one of their entries, so plain editing shows none.
   */
  linkOffers?: Array<BudgetLinkOffer>;
  /**
   * The person's accounts, to name the account a savings or debt line reads and say when it is
   * gone (audit slice 5).
   */
  linkableAccounts?: Array<LinkableAccount>;
  /**
   * Entries that match an account's monthly saving or payment: each gets a "Link to …" button that
   * links it, moving it to Savings or Debt. Nothing is linked unless the person taps.
   */
  accountLinkOffers?: Array<BudgetAccountLinkOffer>;
  /** How the person pays for housing, for the linked housing row. */
  housingStatus?: HousingTenure;
  /** Saves the rent (or household contribution) to the housing details, the one stored value. */
  onSaveHousing?: (monthly: number) => Promise<void>;
  /** Leaves edit mode. Shown as "Finish editing" beside the heading and at the foot (owner item 29). */
  onFinishEditing?: () => void;
  /** Show sole/joint ownership and share controls for sole/new items (profile preference). */
  partnerMode?: boolean;
  /**
   * An "Add a budget expense" request (`?add=1`, the quick action): each new number above 0 opens the
   * everyday expenses add row (else the first spending section's) and focuses its name, on
   * opening the editor or while it is open. 0 asks for nothing.
   */
  addRequest?: number;
  /** This month, for what an entry's dates say. */
  month?: BudgetMonth;
  /** Whether entries offer dates (the `budgetDates` area). Dates already saved always show. */
  canSetDates?: boolean;
  canSetBills?: boolean;
}

const EVERYDAY_EXPENSES = "expenses";

const FREQUENCY_OPTIONS = [
  { value: "monthly", label: perFrequency("monthly") },
  { value: "annual", label: perFrequency("annual") },
  { value: "weekly", label: perFrequency("weekly") },
] as const;
const FREQUENCY_AND_ONCE_OPTIONS = [
  ...FREQUENCY_OPTIONS,
  { value: ONCE_OPTION.value, label: ONCE_OPTION.label.toLowerCase() },
] as const;

/** A safe id fragment from a category name (custom names may hold spaces or symbols). */
const categorySlug = (category: string) =>
  category
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "") || "category";

/** An example for each section's add row, so the empty name field says what goes in it. */
const NAME_EXAMPLES: Record<string, string> = {
  income: "For example, Child Benefit",
  housing: "For example, Rent",
  bills: "For example, Water",
  expenses: "For example, Gym",
  savings: "For example, Holiday fund",
};

const sectionLabel = (category: string) =>
  category === INCOME ? EDITOR.moneyIn : getCategoryLabel(category);

const toAmount = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/**
 * True once a row has been joint while mounted. A joint row switched to sole keeps its ownership
 * field when partner mode is off, so the choice can be changed back (as the account dialogs do).
 */
const useSeenJoint = (isJoint: boolean): boolean => {
  const [seen, setSeen] = useState(isJoint);
  if (isJoint && !seen) {
    setSeen(true);
  }
  return seen || isJoint;
};

/** Savings rows offer Essential too, off by default (owner item 28); only money in has none. */
const hasEssentialSwitch = (entry: Pick<BudgetEntry, "isIncome" | "category">) =>
  !isIncomeEntry(entry);

/** A row's offer: its button text, an accessible name when the text is not enough, its action. */
interface RowLinkOffer {
  label: string;
  ariaLabel?: string;
  onUse: () => void;
}

interface EntryRowProps {
  entry: BudgetEntry;
  onSave: (id: string, update: Partial<BudgetEntry>) => Promise<boolean>;
  onRemove: (entry: BudgetEntry) => void;
  /** Set on a row the saved take-home or housing figure can replace (the person chooses). */
  linkOffer?: RowLinkOffer | null;
  partnerMode?: boolean;
  month: BudgetMonth;
  canSetDates: boolean;
  settingDays: boolean;
  canSetBills: boolean;
}

/** One saved entry, editable where it sits. Text fields save on blur, choices save on change. */
const EntryRow: FC<EntryRowProps> = ({
  entry,
  onSave,
  onRemove,
  linkOffer = null,
  partnerMode = false,
  month,
  canSetDates,
  settingDays,
  canSetBills,
}) => {
  // The amount that counts this month: a change of amount already in force, else the entry's own.
  const saved = budgetAmountInMonth(
    { amount: toAmount(entry.amount), amountChanges: entry.amountChanges },
    month,
  );
  const [name, setName] = useState(entry.name);
  const [amount, setAmount] = useState<number | null>(saved);
  const [pendingEssential, setPendingEssential] = useState(false);
  const [choosingOnce, setChoosingOnce] = useState(false);
  const seenJoint = useSeenJoint(entry.ownership === "joint");
  // The latest typed amount, read on blur after CurrencyInput's own rounding has run.
  const amountRef = useRef<number | null>(saved);

  // A saved change (or a reload after a conflict) shows the saved value. A failed save leaves the
  // entry as it was, so what was typed stays for another try.
  useEffect(() => setName(entry.name), [entry.name]);
  useEffect(() => {
    amountRef.current = saved;
    setAmount(saved);
  }, [saved]);

  const saveName = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setName(entry.name);
      return;
    }
    if (trimmed !== entry.name) {
      void onSave(entry.id, { name: trimmed });
    }
  };

  const saveAmount = () => {
    const next = amountRef.current;
    if (next === null) {
      // A cleared amount is not a change: show the saved amount again and save nothing.
      amountRef.current = saved;
      setAmount(saved);
      return;
    }
    if (next === saved) {
      return;
    }
    void onSave(entry.id, budgetAmountUpdate(entry, month, next));
  };

  return (
    <li className={entryRow()} data-testid={`budget-editor-row-${entry.id}`}>
      <TextInput
        aria-label={`Name of ${entry.name}`}
        data-testid={`budget-editor-name-${entry.id}`}
        id={`budget-editor-name-${entry.id}`}
        maxLength={MAX_BUDGET_NAME_LENGTH}
        size="sm"
        value={name}
        onBlur={saveName}
        onChange={(event) => setName(event.target.value)}
      />
      <div className={rowControls()}>
        <div className={amountField()}>
          <CurrencyInput
            aria-label={`Amount for ${entry.name}`}
            data-testid={`budget-editor-amount-${entry.id}`}
            id={`budget-editor-amount-${entry.id}`}
            size="sm"
            value={amount}
            onBlur={saveAmount}
            onValueChange={(value) => {
              amountRef.current = value;
              setAmount(value);
            }}
          />
        </div>
        <div className={frequencyField()}>
          <Select
            aria-label={`How often for ${entry.name}`}
            data-testid={`budget-editor-frequency-${entry.id}`}
            id={`budget-editor-frequency-${entry.id}`}
            options={canSetBills || entry.oneOff ? FREQUENCY_AND_ONCE_OPTIONS : FREQUENCY_OPTIONS}
            size="sm"
            value={budgetFrequencyChoice(entry)}
            onChange={(event) => {
              const choice = optionValue(FREQUENCY_AND_ONCE_OPTIONS, event.target.value);
              if (choice === "once") {
                setChoosingOnce(true);
              } else if (choice) {
                void onSave(entry.id, repeatingLineUpdate(entry, choice));
              }
            }}
          />
        </div>
        {/* Spending and savings rows offer it; an essential saving counts in Breathing room. */}
        <div className={essentialField()}>
          {!hasEssentialSwitch(entry) ? null : (
            <Switch
              aria-disabled={pendingEssential || undefined}
              aria-label={`Essential: ${entry.name}`}
              checked={entry.isEssential}
              data-testid={`budget-editor-essential-${entry.id}`}
              id={`budget-editor-essential-${entry.id}`}
              label="Essential"
              onChange={(event) => {
                if (pendingEssential) {
                  return;
                }
                setPendingEssential(true);
                void onSave(entry.id, { isEssential: event.target.checked }).finally(() => {
                  setPendingEssential(false);
                });
              }}
            />
          )}
        </div>
      </div>
      <Button
        aria-label={`Delete ${entry.name}`}
        className={removeCell()}
        data-testid={`budget-editor-remove-${entry.id}`}
        id={`budget-editor-remove-${entry.id}`}
        size="sm"
        title={`Delete ${entry.name}`}
        variant="dangerSubtle"
        onClick={() => onRemove(entry)}
      >
        <Icon icon={Trash2} size="sm" stamp="small" />
      </Button>
      {linkOffer ? (
        <p className={sourceLine()}>
          <Button
            aria-label={linkOffer.ariaLabel ?? inPlaceOf(linkOffer.label, entry.name)}
            data-testid={`budget-editor-use-link-${entry.id}`}
            id={`budget-editor-use-link-${entry.id}`}
            size="sm"
            variant="outline"
            onClick={linkOffer.onUse}
          >
            {linkOffer.label}
          </Button>
        </p>
      ) : null}
      {/* E34 C1: sole or joint, and the share a joint entry counts at in the figures. */}
      {partnerMode || seenJoint ? (
        <div className={ownershipCell()}>
          <EntryOwnershipField
            entryName={entry.name}
            idPrefix={`budget-editor-${entry.id}`}
            ownership={entry.ownership === "joint" ? "joint" : "sole"}
            sharePercent={entry.sharePercent ?? null}
            onChange={(ownership, sharePercent) =>
              void onSave(entry.id, { ownership, sharePercent })
            }
          />
        </div>
      ) : null}
      <EntryDates
        canSetBills={canSetBills}
        canSetDates={canSetDates}
        settingDays={settingDays}
        entry={entry}
        idPrefix={`budget-editor-${entry.id}`}
        month={month}
        onSave={(when) => onSave(entry.id, when)}
        onSaveDay={(paymentDay) => onSave(entry.id, { paymentDay })}
      />
      {choosingOnce ? (
        <BudgetOneOffDialog
          entryName={entry.name}
          initial={oneOffDraftFor(entry, saved, month)}
          isIncome={isIncomeEntry(entry)}
          share={entry}
          today={month}
          onClose={() => setChoosingOnce(false)}
          onSave={(values) => onSave(entry.id, values)}
        />
      ) : null}
    </li>
  );
};

interface LinkedEntryRowProps {
  entry: BudgetEntry;
  housingStatus: HousingTenure;
  /** The person's accounts, for a savings or debt line. */
  accounts: ReadonlyArray<LinkableAccount>;
  /** Deletes a savings or debt line the person linked (its stored row). */
  onRemove?: (entry: BudgetEntry) => void;
  /**
   * The stored row a rent or household line stands in for, and how to save its ownership and
   * share (audit slice 5, JO-8): the saved rent is the whole rent, and this row says whether it is
   * shared and the person's share.
   */
  sharedRent?: {
    stored: BudgetEntry;
    onChange: (ownership: "sole" | "joint", sharePercent: number | null) => void;
  };
  /** Saves the person's own pay entry in place of the take-home from the profile. */
  onOverrideTakeHome: (amount: number, endMonth: BudgetMonth | null) => Promise<boolean>;
  onSaveHousing?: (monthly: number) => Promise<void>;
  /**
   * Unlinks the row the person linked (`entry.linkedRowId`): its figure becomes their own, typed
   * on the row from now on. Shown only on a line that stands in for such a row.
   */
  onUnlink?: (entry: BudgetEntry) => Promise<boolean>;
  partnerMode?: boolean;
  month: BudgetMonth;
  canSetDates: boolean;
  settingDays: boolean;
  /** Saves the first and last month on the stored row (`entry.linkedRowId`). */
  onSaveDates: (rowId: string, dates: EntryWhen) => Promise<boolean>;
  onKeepWithDay: (entry: BudgetEntry, paymentDay: number | null) => Promise<boolean>;
}

const sourceWords = (words: LinkedLineSource, to: string) => (
  <>
    {words.before}
    {words.page ? (
      <Link className={sourceLink()} to={to}>
        {words.page}
      </Link>
    ) : null}
    {words.after}
  </>
);

/**
 * A row read from a saved fact (owner items 7 and 33b, decision 1). It is laid out like a saved
 * entry and says where its figure comes from, with a link there. One stored value: typing a
 * take-home figure saves the person's own pay entry, which then wins; typing a rent saves it to the
 * housing details. A mortgage payment comes from the mortgage details, so it is changed there.
 * When the saved fact is not set the row shows "Not set" with where to add it, never £0, and a
 * row the person linked can be unlinked to type their own figure.
 *
 * A savings or debt line (audit slice 5) reads one account's monthly saving or payment at the
 * person's share. Its figure is changed on the account, so it shows no amount field; it says
 * which account it reads, or that the account was removed or changed, and can be unlinked or
 * deleted like an entry.
 */
const LinkedEntryRow: FC<LinkedEntryRowProps> = ({
  entry,
  housingStatus,
  accounts,
  onRemove,
  sharedRent,
  onOverrideTakeHome,
  onSaveHousing,
  onUnlink,
  partnerMode = false,
  month,
  canSetDates,
  settingDays,
  onSaveDates,
  onKeepWithDay,
}) => {
  const ukRules = useUkRules();
  const notSet = isNotSetEntry(entry);
  const saved: number | null = notSet ? null : toAmount(entry.amount);
  const [amount, setAmount] = useState<number | null>(saved);
  const amountRef = useRef<number | null>(saved);
  const [unlinking, setUnlinking] = useState(false);
  useEffect(() => {
    amountRef.current = saved;
    setAmount(saved);
  }, [saved]);

  const storedRowId = entry.linkedRowId;
  const isTakeHome = entry.linked === "take_home";
  const isAccountLine = isBudgetAccountLink(entry.linked);
  const isMortgage = !isTakeHome && !isAccountLine && housingStatus === "mortgage";
  const idPart = entry.id.replaceAll(/[^a-z0-9-]/gi, "-");
  const sourceId = `budget-editor-source-${idPart}`;
  const action = notSet ? notSetActionFor(entry, housingStatus, accounts, ukRules) : null;
  const account = isAccountLine ? linkedAccountFor(entry, accounts) : null;
  const accountPage =
    entry.linked === "savings"
      ? { to: "/app/savings", label: "Savings" }
      : { to: "/app/debt", label: "Debt" };
  // A shared rent shows the person's share; the whole rent is what the housing details hold.
  const rentShared = sharedRent?.stored.ownership === "joint";
  const rentSeenJoint = useSeenJoint(rentShared);
  const isHousehold = entry.linked === "housing" && housingStatus === "living_with_family";
  // Take-home, a mortgage payment and an account's amount are changed on their own pages; a rent
  // can be typed here, unless it is shared and set (the figure shown is a share, the field would
  // be the whole rent). A shared rent that is not set keeps the field, so the rent can be added.
  const showsInput =
    !isMortgage && !isAccountLine && !(rentShared && !notSet) && !(isTakeHome && notSet);

  const saveAmount = async () => {
    const next = amountRef.current;
    if (next === null || (saved !== null && Math.round(next * 100) === Math.round(saved * 100))) {
      amountRef.current = saved;
      setAmount(saved);
      return;
    }
    if (isTakeHome) {
      await onOverrideTakeHome(next, entry.endMonth ?? null);
      return;
    }
    try {
      await onSaveHousing?.(next);
    } catch {
      // The page shows what went wrong; the field keeps what was typed.
    }
  };

  const unlink = async () => {
    if (!onUnlink || unlinking) {
      return;
    }
    setUnlinking(true);
    try {
      await onUnlink(entry);
    } finally {
      setUnlinking(false);
    }
  };

  const source = isBudgetAccountLink(entry.linked)
    ? sourceWords(
        accountLineSource(entry.linked, account?.name ?? null, notSet, accountPage.label),
        accountPage.to,
      )
    : isTakeHome
      ? sourceWords(takeHomeLineSource(notSet, "Profile", ukRules), "/app/profile")
      : isMortgage
        ? sourceWords(mortgageLineSource(notSet), "/app/mortgage")
        : housingLineSource(
            notSet ? "notSet" : isHousehold ? "household" : rentShared ? "shared" : "rent",
            rentShared,
          );

  return (
    <li className={entryRow()} data-testid={`budget-editor-row-${idPart}`}>
      <span className={linkedName()} id={`budget-editor-name-${idPart}`}>
        {entry.name}
      </span>
      <div className={rowControls()}>
        <div className={amountField()}>
          {showsInput ? (
            <CurrencyInput
              aria-describedby={sourceId}
              aria-label={`Amount for ${entry.name}`}
              data-testid={`budget-editor-amount-${idPart}`}
              id={`budget-editor-amount-${idPart}`}
              size="sm"
              value={amount}
              onBlur={() => void saveAmount()}
              onValueChange={(value) => {
                amountRef.current = value;
                setAmount(value);
              }}
            />
          ) : (
            <span
              className={linkedAmount()}
              data-testid={`budget-editor-figure-${idPart}`}
              id={`budget-editor-figure-${idPart}`}
            >
              <Money
                notSetAction={
                  action ? (
                    <Link className={sourceLink()} to={action.to}>
                      {action.label}
                    </Link>
                  ) : undefined
                }
                size="sm"
                value={saved}
              />
            </span>
          )}
        </div>
        <div className={frequencyField()}>
          <span className={linkedAmount()}>a month</span>
        </div>
        <div className={essentialField()} />
      </div>
      {isAccountLine && entry.linkedRowId && onRemove ? (
        <Button
          aria-label={`Delete ${entry.name}`}
          className={removeCell()}
          data-testid={`budget-editor-remove-${idPart}`}
          id={`budget-editor-remove-${idPart}`}
          size="sm"
          title={`Delete ${entry.name}`}
          variant="dangerSubtle"
          onClick={() => onRemove(entry)}
        >
          <Icon icon={Trash2} size="sm" stamp="small" />
        </Button>
      ) : (
        <span className={removeCell()} />
      )}
      <p className={sourceLine()} data-testid={sourceId} id={sourceId}>
        {source}
      </p>
      {/* A shared rent counts at its share (JO-8); a mortgage's share is on the mortgage account. */}
      {sharedRent && (partnerMode || rentSeenJoint) ? (
        <div className={ownershipCell()}>
          <EntryOwnershipField
            entryName={entry.name}
            idPrefix={`budget-editor-${idPart}`}
            ownership={sharedRent.stored.ownership === "joint" ? "joint" : "sole"}
            sharePercent={sharedRent.stored.sharePercent ?? null}
            onChange={sharedRent.onChange}
          />
        </div>
      ) : null}
      <EntryDates
        canSetDates={canSetDates}
        settingDays={settingDays}
        entry={entry}
        idPrefix={`budget-editor-${idPart}`}
        linked
        month={month}
        onSave={storedRowId ? (dates) => onSaveDates(storedRowId, dates) : undefined}
        onSaveDay={(paymentDay) =>
          storedRowId ? onSaveDates(storedRowId, { paymentDay }) : onKeepWithDay(entry, paymentDay)
        }
      />
      {entry.linkedRowId && onUnlink ? (
        <div className={sourceLine()}>
          <Button
            data-testid={`budget-editor-unlink-${idPart}`}
            id={`budget-editor-unlink-${idPart}`}
            disabled={unlinking}
            size="sm"
            variant="outline"
            onClick={() => void unlink()}
          >
            {TYPE_OWN_FIGURE}
          </Button>
        </div>
      ) : null}
    </li>
  );
};

interface AddEntryRowProps {
  category: string;
  /** The id fragment for this section's controls. */
  slug: string;
  label: string;
  onAdd: (entry: NewEntryFields) => Promise<boolean>;
  month: BudgetMonth;
  canSetDates: boolean;
  settingDays: boolean;
  canSetBills: boolean;
}

/** What the add row collects: the same fields a saved row shows (owner item 26). */
interface NewEntryFields {
  name: string;
  amount: number;
  frequency: BudgetEntry["frequency"];
  isEssential: boolean;
  ownership: "sole" | "joint";
  sharePercent: number | null;
  /** Only what the person set: an entry with none sends no dates. */
  when?: Omit<EntryWhen, "amount" | "frequency">;
}

type NewEntryDraft = Omit<NewEntryFields, "amount"> & { amount: number | null };

const emptyDraft = (category: string): NewEntryDraft => ({
  name: "",
  amount: null,
  frequency: "monthly",
  isEssential: defaultEssential(category),
  ownership: "sole",
  sharePercent: null,
});

const repeatingDraft = (
  draft: NewEntryDraft,
  frequency: BudgetEntry["frequency"],
  category: string,
): NewEntryDraft => {
  if (draft.when?.oneOff) {
    return {
      ...draft,
      frequency,
      isEssential: defaultEssential(category),
      when: undefined,
    };
  }
  const { dueMonths, ...dates } = draft.when ?? {};
  return {
    ...draft,
    frequency,
    when: frequency === "annual" || !dueMonths ? draft.when : dates,
  };
};

/**
 * The add row at the head of each section: a quiet "Add to …" button beside the heading that opens
 * a row under it, so the editor does not show an empty form in every section. It holds the same
 * fields, in the same sizes and columns, as a saved row: name, amount, how often, Essential and
 * sole or joint.
 */
const AddEntryRow: FC<AddEntryRowProps & { partnerMode?: boolean; openRequest?: number }> = ({
  category,
  slug,
  label,
  onAdd,
  partnerMode = false,
  openRequest = 0,
  month,
  canSetDates,
  settingDays,
  canSetBills,
}) => {
  const [open, setOpen] = useState(openRequest > 0);
  // A new request (a number above 0 not seen before) opens the row, even one already mounted.
  const [seenRequest, setSeenRequest] = useState(openRequest);
  if (openRequest !== seenRequest) {
    setSeenRequest(openRequest);
    if (openRequest > 0) {
      setOpen(true);
    }
  }
  const nameRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  // Set when the row closes from an Add or a Cancel, so focus goes back to the opener (UX A3).
  const returnFocus = useRef(false);
  const [draft, setDraft] = useState(() => emptyDraft(category));
  const edit = (update: Partial<NewEntryDraft>) => setDraft((prev) => ({ ...prev, ...update }));
  const { name, amount, isEssential, ownership, sharePercent, when } = draft;
  const [choosingOnce, setChoosingOnce] = useState(false);
  const [adding, setAdding] = useState(false);
  const showEssential = category !== INCOME;
  const newLabel = name.trim() || `new entry in ${label}`;

  const saveWhen = async ({
    amount: total = amount,
    frequency = draft.frequency,
    ...next
  }: EntryWhen) => {
    edit({ amount: total, frequency, when: { ...when, ...next } });
    return true;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || adding) {
      return;
    }
    if (when?.oneOff && !(amount !== null && amount > 0)) {
      setChoosingOnce(true);
      return;
    }
    setAdding(true);
    const fitsDay = takesBudgetPaymentDay({ ...when, frequency: draft.frequency });
    const added = await onAdd({
      ...draft,
      when: fitsDay || !when ? when : { ...when, paymentDay: null },
      name: trimmed,
      amount: amount ?? 0,
      isEssential: showEssential ? isEssential : true,
      sharePercent: ownership === "joint" ? sharePercent : null,
    });
    setAdding(false);
    // Keep what was typed when the save failed, so it can be tried again.
    if (added) {
      close();
    }
  };

  const close = () => {
    returnFocus.current = true;
    setDraft(emptyDraft(category));
    setOpen(false);
  };

  // A layout effect, so focus moves in the same frame the row opens or closes and never sits on
  // the page in between.
  useLayoutEffect(() => {
    if (open) {
      nameRef.current?.focus();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      openerRef.current?.focus();
    }
  }, [open]);
  // A new request on a row already open moves focus to its name again.
  useLayoutEffect(() => {
    if (seenRequest > 0) {
      nameRef.current?.focus();
    }
  }, [seenRequest]);

  if (!open) {
    return (
      <div>
        <Button
          ref={openerRef}
          data-testid={`budget-editor-open-add-${slug}`}
          id={`budget-editor-open-add-${slug}`}
          size="sm"
          variant="ghost"
          onClick={() => setOpen(true)}
        >
          <Icon icon={Plus} size="sm" stamp="small" />
          {addToLabel(category)}
        </Button>
      </div>
    );
  }

  // While the add saves, the row is locked: the save sends what was there when Add was pressed, so
  // a change made after that was never saved and the saved row then showed the old value (an
  // Essential switch pressed straight after Add "flipped back", 10 Dec 2026). Text fields go read
  // only rather than disabled, so a field pressed Enter in keeps focus.
  return (
    <form className={addRow()} onSubmit={(event) => void submit(event)}>
      <TextInput
        ref={nameRef}
        aria-label={`New entry name in ${label}`}
        data-testid={`budget-editor-new-name-${slug}`}
        id={`budget-editor-new-name-${slug}`}
        maxLength={MAX_BUDGET_NAME_LENGTH}
        placeholder={NAME_EXAMPLES[category] ?? "Name"}
        readOnly={adding}
        size="sm"
        value={name}
        onChange={(event) => edit({ name: event.target.value })}
      />
      <div className={rowControls()}>
        <div className={amountField()}>
          <CurrencyInput
            aria-label={`New entry amount in ${label}`}
            data-testid={`budget-editor-new-amount-${slug}`}
            id={`budget-editor-new-amount-${slug}`}
            readOnly={adding}
            size="sm"
            value={amount}
            onValueChange={(next) => edit({ amount: next })}
          />
        </div>
        <div className={frequencyField()}>
          <Select
            aria-label={`How often for new entry in ${label}`}
            data-testid={`budget-editor-new-frequency-${slug}`}
            disabled={adding}
            id={`budget-editor-new-frequency-${slug}`}
            options={canSetBills ? FREQUENCY_AND_ONCE_OPTIONS : FREQUENCY_OPTIONS}
            size="sm"
            value={budgetFrequencyChoice({ ...when, frequency: draft.frequency })}
            onChange={(event) => {
              const next = optionValue(FREQUENCY_AND_ONCE_OPTIONS, event.target.value);
              if (next === "once") {
                setChoosingOnce(true);
              } else if (next) {
                setDraft((prev) => repeatingDraft(prev, next, category));
              }
            }}
          />
        </div>
        <div className={essentialField()}>
          {showEssential ? (
            <Switch
              aria-label={`Essential: ${newLabel}`}
              checked={isEssential}
              data-testid={`budget-editor-new-essential-${slug}`}
              disabled={adding}
              id={`budget-editor-new-essential-${slug}`}
              label="Essential"
              onChange={(event) => edit({ isEssential: event.target.checked })}
            />
          ) : null}
        </div>
      </div>
      <span className={removeCell()} />
      {partnerMode ? (
        <div className={ownershipCell()}>
          <EntryOwnershipField
            entryName={newLabel}
            locked={adding}
            idPrefix={`budget-editor-new-${slug}`}
            ownership={ownership}
            sharePercent={sharePercent}
            onChange={(nextOwnership, nextShare) => {
              edit({ ownership: nextOwnership, sharePercent: nextShare });
            }}
          />
        </div>
      ) : null}
      {!adding ? (
        <EntryDates
          canSetBills={canSetBills}
          canSetDates={canSetDates}
          settingDays={settingDays}
          entry={{
            ...when,
            name: name.trim(),
            amount,
            frequency: draft.frequency,
            isIncome: category === INCOME,
            ownership,
            sharePercent,
          }}
          idPrefix={`budget-editor-new-${slug}`}
          month={month}
          onSave={saveWhen}
          onSaveDay={(paymentDay) => saveWhen({ paymentDay })}
        />
      ) : null}
      {choosingOnce ? (
        <BudgetOneOffDialog
          entryName={name.trim()}
          initial={oneOffDraftFor({ ...when }, amount, month)}
          isIncome={category === INCOME}
          share={draft}
          today={month}
          onClose={() => setChoosingOnce(false)}
          onSave={async (values) => {
            edit({ isEssential: false });
            return saveWhen(values);
          }}
        />
      ) : null}
      <div className={addActions()}>
        <Button
          aria-label={`Add to ${label}`}
          data-testid={`budget-editor-add-${slug}`}
          // Focus race (slice 6): while it saves the button is pending (aria-busy, aria-disabled),
          // not disabled, so keyboard focus never drops to the page; it and submit ignore presses.
          disabled={!name.trim()}
          id={`budget-editor-add-${slug}`}
          pending={adding}
          size="sm"
          type="submit"
          variant="outline"
        >
          <Icon icon={Plus} size="sm" stamp="small" />
          {adding ? "Adding…" : "Add"}
        </Button>
        <Button
          // Nothing to cancel once the add is sent: it stays focusable but ignores presses.
          aria-disabled={adding || undefined}
          data-testid={`budget-editor-cancel-add-${slug}`}
          id={`budget-editor-cancel-add-${slug}`}
          size="sm"
          variant="ghost"
          onClick={() => {
            if (!adding) {
              close();
            }
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
};

/**
 * The budget page in edit mode (E16 round 3): every entry editable where it sits, added and
 * removed inline, each change saved as it is made with one quiet confirmation (E3). Removing asks
 * first, because deletes are permanent (U2, D1).
 */
export const BudgetEditor: FC<BudgetEditorProps> = ({
  entries,
  categories,
  onAdd,
  onUpdate,
  onDelete,
  onAddCategory,
  onDeleteCategory,
  removableCategories = [],
  linkedEntries = [],
  shadowedIds = [],
  linkOffers = [],
  linkableAccounts = [],
  accountLinkOffers = [],
  housingStatus = null,
  onSaveHousing,
  onFinishEditing,
  partnerMode = false,
  addRequest = 0,
  month: monthProp,
  canSetDates = false,
  canSetBills = false,
}) => {
  const [thisMonth] = useState(() => getUkMonth(new Date()));
  const month = monthProp ?? thisMonth;
  const toastApi = useOptionalToast();
  const { formatCurrency } = useFormatCurrency();
  // One save message at a time: each new one replaces the last, so toasts never pile up.
  const lastToast = useRef<string | null>(null);
  const toast = toastApi
    ? {
        toast: (options: { title: string }) => {
          if (lastToast.current) {
            toastApi.dismiss(lastToast.current);
          }
          lastToast.current = toastApi.toast(options);
        },
      }
    : null;

  // Leaving edit mode clears the last save message, so it never sits beside a scenario.
  useEffect(() => {
    return () => {
      if (lastToast.current) {
        toastApi?.dismiss(lastToast.current);
      }
    };
  }, [toastApi]);
  const [toRemove, setToRemove] = useState<BudgetEntry | null>(null);
  const [removing, setRemoving] = useState(false);
  // Where focus goes once a deleted row has gone (UX A3): the next row's name, else the heading.
  const pendingFocus = useRef<string | null>(null);
  const editor = budgetEditor();
  const section = editorSection();

  // The read view's order: money in first, then spending in its fixed order, empty categories at the
  // foot. Taken once on opening, so a section never jumps while its amount is being typed; a
  // category added while editing joins the foot. Empty categories stay here so they can be filled.
  const [rankedOrder] = useState(() =>
    rankCategories(categories, [...entries, ...linkedEntries], { keepEmpty: true }).map(
      (r) => r.category,
    ),
  );
  const sectionOrder = Array.from(
    new Set([INCOME, ...rankedOrder.filter((c) => categories.includes(c)), ...categories]),
  );
  // Where "Add a budget expense" starts: everyday expenses, as on the app, or the first spending section
  // when this budget has no such category. Chosen once per request, so a section that appears
  // later (after an add) does not open its row for the same request.
  const addTargetFor = (request: number) => {
    if (request <= 0) {
      return null;
    }
    if (sectionOrder.includes(EVERYDAY_EXPENSES)) {
      return EVERYDAY_EXPENSES;
    }
    return sectionOrder.find((category) => category !== INCOME);
  };
  const [addTarget, setAddTarget] = useState(() => ({
    request: addRequest,
    category: addTargetFor(addRequest),
  }));
  if (addTarget.request !== addRequest) {
    setAddTarget({ request: addRequest, category: addTargetFor(addRequest) });
  }

  const [settingDays, setSettingDays] = useState(false);
  const [openedWith] = useState(() => new Set(entries.map((e) => e.id)));
  const isNew = (entry: BudgetEntry) => !openedWith.has(entry.id);
  // Saved rows a linked row stands in for count nowhere, so they are not listed.
  const shown = entries.filter((e) => !shadowedIds.includes(e.id));
  const listed = [...shown.filter(isNew).toReversed(), ...shown.filter((e) => !isNew(e))];
  const entriesFor = (category: string) =>
    category === INCOME
      ? listed.filter(isIncomeEntry)
      : listed.filter((e) => e.category === category && !isIncomeEntry(e));
  const linkedFor = (category: string) =>
    linkedEntries.filter((e) =>
      category === INCOME ? isIncomeEntry(e) : e.category === category && !isIncomeEntry(e),
    );
  const money = (value: number) => formatCurrency(value, { maximumFractionDigits: 0 });
  // A row the saved take-home or housing figure can replace, by the person's choice: the button
  // stores the link on the row and sets its amount to £0, so the saved figure is the one value.
  const linkOfferFor = (entry: BudgetEntry): RowLinkOffer | null => {
    // An entry that matches an account's monthly amount (audit slice 5): linking moves it to
    // Savings or Debt and stores no amount, so the account's figure counts once.
    const accountOffer = accountLinkOffers.find((o) => o.rowId === entry.id);
    if (accountOffer) {
      return {
        label: ACCOUNT_LINK.link(accountOffer.accountName),
        ariaLabel: linkEntryTo(entry.name, accountOffer.accountName),
        onUse: () =>
          void save(entry.id, {
            amount: 0,
            category: BUDGET_ACCOUNT_LINK_CATEGORY[accountOffer.link],
            linkKind: accountOffer.link,
            linkAccountId: accountOffer.accountId,
          }),
      };
    }
    const offer = linkOffers.find((o) => o.rowIds.includes(entry.id));
    if (!offer) {
      return null;
    }
    // A joint row linked to the whole rent counts the person's share (JO-8), so the label says so.
    const atShare =
      offer.link === "housing" && offer.kind === "rent" && entry.ownership === "joint"
        ? money(applyBudgetEntryShare(offer.monthly, entry))
        : null;
    return {
      label: usesSavedFigure(offer, money(offer.monthly), atShare),
      onUse: () => void save(entry.id, { amount: 0, linkKind: offer.link }),
    };
  };

  const save = async (id: string, update: Partial<BudgetEntry>) => {
    try {
      await onUpdate(id, update);
      toast?.toast({ title: EDITOR.saved });
      return true;
    } catch {
      // The page shows what went wrong; the field keeps what was typed.
      return false;
    }
  };

  const add =
    (category: string, options?: { replacesLinkedLine?: boolean }) =>
    async (fields: NewEntryFields) => {
      const isIncome = category === INCOME;
      try {
        const entry: NewBudgetEntry = {
          category,
          name: fields.name,
          amount: fields.amount,
          frequency: fields.frequency,
          isIncome,
          isPrimaryIncome: false,
          isEssential: isIncome ? true : fields.isEssential,
          ownership: fields.ownership,
          sharePercent: fields.sharePercent,
          notes: null,
          isDefault: false,
          ...fields.when,
        };
        await (options ? onAdd(entry, options) : onAdd(entry));
        // The new row on the page is the confirmation, so no message.
        return true;
      } catch {
        return false;
      }
    };

  // Typing over the linked take-home saves the person's own pay (owner item 7): back on the row it
  // replaced, unlinked, when there is one, else as a new entry. Either way it is then their figure.
  // An entry of theirs that starts later still takes over from it when it did before.
  const overrideTakeHome = (amount: number, endMonth: BudgetMonth | null) => {
    const replaced = entries.find((e) => shadowedIds.includes(e.id) && e.linkKind === "take_home");
    if (replaced) {
      return save(replaced.id, { amount, frequency: "monthly", linkKind: null });
    }
    return add(INCOME, { replacesLinkedLine: true })({
      name: "Take-home pay",
      amount,
      frequency: "monthly",
      isEssential: true,
      ownership: "sole",
      sharePercent: null,
      when: endMonth ? { ...NO_BUDGET_DATES, endMonth } : undefined,
    });
  };

  const keepWithDay = async (line: BudgetEntry, paymentDay: number | null) => {
    try {
      await onAdd({
        ...linkedBudgetEntry("housing", null, line.endMonth),
        name: line.name,
        isPrimaryIncome: false,
        notes: null,
        isDefault: false,
        paymentDay,
      });
      toast?.toast({ title: EDITOR.saved });
      return true;
    } catch {
      return false;
    }
  };

  // "Type my own figure" (decision 1): the linked row keeps the figure it showed as the person's
  // own, monthly and at the same share, and stops reading the saved fact. A line that was not set
  // keeps no figure, and its amount field takes focus so the person can type one.
  const unlink = async (entry: BudgetEntry) => {
    const rowId = entry.linkedRowId;
    if (!rowId) {
      return false;
    }
    const done = await save(rowId, {
      linkKind: null,
      linkAccountId: null,
      amount: entry.notSet ? 0 : toAmount(entry.amount),
      frequency: "monthly",
      ownership: entry.ownership === "joint" ? "joint" : "sole",
      sharePercent: entry.ownership === "joint" ? (entry.sharePercent ?? null) : null,
    });
    if (done) {
      pendingFocus.current = `budget-editor-amount-${rowId}`;
    }
    return done;
  };

  // A linked rent line carries the stored row's ownership and share (JO-8).
  const sharedRentFor = (entry: BudgetEntry) => {
    if (entry.linked !== "housing" || !entry.linkedRowId) {
      return;
    }
    // Only a rent is shared: a household contribution is already the person's own payment.
    if (housingStatus !== "renting") {
      return;
    }
    const stored = entries.find((e) => e.id === entry.linkedRowId);
    if (!stored) {
      return;
    }
    return {
      stored,
      onChange: (ownership: "sole" | "joint", sharePercent: number | null) =>
        void save(stored.id, { ownership, sharePercent }),
    };
  };

  const saveHousing = async (monthly: number) => {
    if (!onSaveHousing) {
      return;
    }
    await onSaveHousing(monthly);
    toast?.toast({ title: EDITOR.saved });
  };

  /** The next row's name field in the deleted entry's section, else that section's heading. */
  const focusTargetAfterDelete = (entry: BudgetEntry) => {
    const category = isIncomeEntry(entry) ? INCOME : entry.category;
    const rows = entriesFor(category);
    const index = rows.findIndex((e) => e.id === entry.id);
    const next = rows[index + 1] ?? rows[index - 1];
    return next
      ? `budget-editor-name-${next.id}`
      : `budget-editor-section-${categorySlug(category)}`;
  };

  // Runs after every render until the target is on the page, so it lands once the row has gone
  // and the dialog has let go of focus.
  // oxlint-disable-next-line @nkzw/require-use-effect-arguments -- runs after every render until the target is on the page (see above).
  useEffect(() => {
    const id = pendingFocus.current;
    if (!id || toRemove) {
      return;
    }
    const target = document.getElementById(id);
    if (target) {
      pendingFocus.current = null;
      target.focus();
    }
  });

  const confirmRemove = async () => {
    if (!toRemove) {
      return;
    }
    const target = focusTargetAfterDelete(toRemove);
    setRemoving(true);
    let removed: boolean;
    try {
      removed = (await onDelete(toRemove.id)) !== false;
    } catch {
      removed = false;
    }
    if (removed) {
      pendingFocus.current = target;
    }
    setRemoving(false);
    setToRemove(null);
    if (removed) {
      toast?.toast({ title: EDITOR.deleted });
    }
  };

  const rowFor = (entry: BudgetEntry) => (
    <EntryRow
      partnerMode={partnerMode}
      entry={entry}
      key={entry.id}
      linkOffer={linkOfferFor(entry)}
      onRemove={setToRemove}
      onSave={save}
      canSetBills={canSetBills}
      canSetDates={canSetDates}
      settingDays={settingDays}
      month={month}
    />
  );

  return (
    <Card
      grain="standard"
      aria-labelledby="budget-editor-heading"
      as="section"
      data-testid="budget-editor"
      className={editor.root}
      id="budget-editor"
      padding="none"
    >
      <div className={editor.header}>
        <div className={section.headingRow}>
          <h2 className={editor.title} id="budget-editor-heading" tabIndex={-1}>
            {EDITOR.heading}
          </h2>
          {onFinishEditing ? (
            <Button
              data-testid="finish-editing-btn"
              id="finish-editing-btn"
              onClick={onFinishEditing}
            >
              {EDITOR.finish}
            </Button>
          ) : null}
        </div>
        <p className={editor.hint}>Changes save as you go.</p>
        {/* What the rows' Essential switches mean, said once where they are. */}
        <p className={editor.hint}>{ESSENTIAL_SPENDING_HINT}</p>
        <Button
          className={editor.paymentDates}
          data-testid="budget-editor-payment-dates-btn"
          id="budget-editor-payment-dates-btn"
          size="sm"
          variant="outline"
          onClick={() => setSettingDays((setting) => !setting)}
        >
          {settingDays ? PAYMENT_DAY.hide : PAYMENT_DAY.set}
        </Button>
      </div>

      <div className={editor.sections}>
        {sectionOrder.map((category) => {
          const label = sectionLabel(category);
          const rows = entriesFor(category);
          const linkedRows = linkedFor(category);
          const slug = categorySlug(category);
          const headingId = `budget-editor-section-${slug}`;
          // Income entries in a custom category show under Money in but still belong to it.
          const isEmpty = !entries.some((e) => e.category === category);
          return (
            <section aria-labelledby={headingId} className={section.root} key={category}>
              <div className={section.headingRow}>
                <h3 className={section.heading} id={headingId} tabIndex={-1}>
                  {label}
                </h3>
                <AddEntryRow
                  category={category}
                  openRequest={category === addTarget.category ? addTarget.request : 0}
                  partnerMode={partnerMode}
                  label={label}
                  slug={slug}
                  onAdd={add(category)}
                  canSetBills={canSetBills}
                  canSetDates={canSetDates}
                  settingDays={settingDays}
                  month={month}
                />
                {onDeleteCategory && removableCategories.includes(category) && isEmpty ? (
                  <Button
                    data-testid={`budget-editor-remove-category-${slug}`}
                    id={`budget-editor-remove-category-${slug}`}
                    size="sm"
                    variant="ghost"
                    onClick={() => onDeleteCategory(category)}
                  >
                    {removeCategory(category)}
                  </Button>
                ) : null}
              </div>
              {rows.length > 0 || linkedRows.length > 0 ? (
                <ul className={section.list}>
                  {rows.filter(isNew).map(rowFor)}
                  {linkedRows.map((entry) => (
                    <LinkedEntryRow
                      accounts={linkableAccounts}
                      partnerMode={partnerMode}
                      entry={entry}
                      housingStatus={housingStatus}
                      key={entry.id}
                      sharedRent={sharedRentFor(entry)}
                      onRemove={(line) =>
                        // The stored row is what is deleted; the dialog names the line.
                        line.linkedRowId
                          ? setToRemove({ ...line, id: line.linkedRowId })
                          : undefined
                      }
                      onOverrideTakeHome={overrideTakeHome}
                      onSaveHousing={saveHousing}
                      onUnlink={unlink}
                      canSetDates={canSetDates}
                      settingDays={settingDays}
                      month={month}
                      onSaveDates={save}
                      onKeepWithDay={keepWithDay}
                    />
                  ))}
                  {rows.filter((e) => !isNew(e)).map(rowFor)}
                </ul>
              ) : (
                <p className={section.empty}>{EDITOR.noEntries}</p>
              )}
            </section>
          );
        })}
      </div>

      {/* Here too, not only in the set-up, so a budget made before still has them. */}
      <div className={editor.childCosts}>
        <ChildCosts entries={entries} onAdd={(entry) => onAdd(entry)} />
      </div>

      {onAddCategory || onFinishEditing ? (
        <div className={editor.foot}>
          {onAddCategory ? (
            <Button
              data-testid="budget-editor-add-category-btn"
              id="budget-editor-add-category-btn"
              size="sm"
              variant="outline"
              onClick={onAddCategory}
            >
              <Icon icon={Plus} size="sm" stamp="small" />
              {ADD_CATEGORY.add}
            </Button>
          ) : null}
          {/* Owner item 29: the way out at the foot too, so a long budget needs no scroll back. */}
          {onFinishEditing ? (
            <Button
              data-testid="budget-editor-finish-editing-btn"
              id="budget-editor-finish-editing-btn"
              onClick={onFinishEditing}
            >
              {EDITOR.finish}
            </Button>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        scope="single"
        confirmLabel={EDITOR.deleteEntry}
        description={
          toRemove?.notSet ? (
            <p>
              {toRemove.name} {EDITOR.deleteTail}
            </p>
          ) : toRemove ? (
            <p>
              {toRemove.name},{" "}
              <span className={figure()}>
                {formatCurrency(
                  budgetAmountInMonth({ ...toRemove, amount: toAmount(toRemove.amount) }, month),
                  { maximumFractionDigits: 0 },
                )}
              </span>{" "}
              {perFrequency(toRemove.frequency, toRemove.oneOff)}, {EDITOR.deleteTail}
            </p>
          ) : (
            ""
          )
        }
        id="budget-editor-confirm-remove"
        open={toRemove !== null}
        pending={removing}
        title={deleteTitle(toRemove?.name ?? "entry")}
        tone="danger"
        onConfirm={confirmRemove}
        onOpenChange={(open) => {
          if (!open) {
            setToRemove(null);
          }
        }}
      />
    </Card>
  );
};
