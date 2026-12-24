import type { ReceiptReading } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import { fillFromReceipt, receiptFilledLine, receiptSourceOf } from "@flump/copy/receiptReading";
import {
  addedAnotherLine,
  categoryHint,
  categoryShortLabel,
  FREQUENCY_OPTIONS,
  RECORD_FORM,
  recordDateRangeError,
  SOURCE_OPTIONS,
  TYPE_OPTIONS,
} from "@flump/copy/selfAssessment";
import {
  getCategoriesForSource,
  linkableAccountsFor,
  linkFits,
  SUPPORTED_UK_TAX_YEARS,
} from "@flump/finance-engine/self-assessment";
import type { TaxAccount, TaxSource } from "@flump/finance-engine/self-assessment";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import type { ReceiptChange } from "../../data/receiptFiles";
import type { ReceiptReadingClient } from "../../data/receiptReading";
import type { TaxRecordValues } from "../../data/taxRecords";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { ReceiptField } from "../ReceiptField/ReceiptField";
import { useReceiptDraft } from "../ReceiptField/useReceiptDraft";
import type { ReceiptDraftOptions } from "../ReceiptField/useReceiptDraft";
import { ReceiptReader } from "../ReceiptReader/ReceiptReader";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./TaxRecordForm.styles";

type Frequency = TaxRecordValues["frequency"];
type RecordType = TaxRecordValues["type"];

/** What the form edits. `amount` is null until one is typed: blank is never £0. */
export interface TaxRecordDraft {
  name: string;
  source: TaxSource;
  type: RecordType;
  category: string;
  amount: number | null;
  /** "YYYY-MM-DD", or "" for none yet. */
  date: string;
  frequency: Frequency;
  /** "" for none. */
  endDate: string;
  notes: string;
  /** The account the record describes, or null when it is not linked. */
  accountId: string | null;
}

export interface TaxRecordFormProps extends ReceiptDraftOptions {
  mode: "add" | "edit";
  initial: TaxRecordDraft;
  /** The person's accounts, for the "Linked account" choice on rental and savings records. */
  accounts?: ReadonlyArray<TaxAccount>;
  /** The record just added with "Add and start another", said at the top of the form. */
  addedName?: string | null;
  /**
   * Add only: the receipt reading calls, when "Fill in from receipt" is offered on a new expense
   * (the `receiptReading` flag is on). Null or missing leaves it out.
   */
  receiptReading?: ReceiptReadingClient | null;
  /** Opens the stored receipt's viewer ("View receipt"). */
  onViewReceipt?: () => void;
  /** A save or delete is running: the buttons say so and ignore presses. */
  saving?: boolean;
  /** What went wrong with the last save or delete. */
  error?: string | null;
  /** The connection dropped: what was typed stays, nothing is sent, and one line says so. */
  offline?: boolean;
  onSave: (values: TaxRecordValues, receipt: ReceiptChange) => void;
  /** Add only: saves the record and starts the next one. No button when left out. */
  onSaveAndAddAnother?: (values: TaxRecordValues, receipt: ReceiptChange) => void;
  /** Every press of Save, before the checks: the screen clears the last save's error. */
  onTry?: () => void;
  /** A Save refused for a field: the screen brings the top of the form into view. */
  onInvalid?: () => void;
  onCancel: () => void;
  /** Edit only: asks to delete the record (the screen confirms first). */
  onDelete?: () => void;
  /** Defaults to "tax-record-form". */
  testID?: string;
}

/** The choice of no account; an account id is never this. */
const NOT_LINKED = "none";

/** Web's `PAYE_SALARY_CATEGORY`: a new record cannot be salary; a saved one keeps it. */
const PAYE_SALARY_CATEGORY = "paye_salary";

/** Web's `selectableCategories`. */
const selectableCategories = (source: TaxSource, type: RecordType, currentCategory?: string) =>
  getCategoriesForSource(source, type).filter(
    (c) => c.id !== PAYE_SALARY_CATEGORY || c.id === currentCategory,
  );

// Web's dialog: a record's date must fall inside the tax years the engine supports, so a record
// is never saved where no year lists it. A tax year, not money.
const FIRST_START = SUPPORTED_UK_TAX_YEARS[0].slice(0, 4);
const LAST_START = SUPPORTED_UK_TAX_YEARS.at(-1)?.slice(0, 4) ?? FIRST_START;
const LAST_END = String(Number(LAST_START) + 1);
const EARLIEST_RECORD_DATE = `${FIRST_START}-04-06`;
const LATEST_RECORD_DATE = `${LAST_END}-04-05`;
const DATE_RANGE_ERROR = recordDateRangeError(Number(FIRST_START), Number(LAST_END));

/**
 * Add or edit one tax record, with web's fields and words (`TaxRecordDialog`): name, amount, how
 * often, the date (or first payment) and an end date for a regular record, the income source and
 * type, and under "Category and notes" the category with web's short names and hints, and notes.
 * A rental or savings record can be linked to the account it describes. Under the notes, the receipt (optional), as web's:
 * add one from the camera, the photos or the files, see its name, replace or remove it, and view
 * the stored one. While receipts can be read, a new expense starts with its receipt, and a press
 * fills in the rest for the person to check. It saves nothing itself: the screen sends the change and passes back what went
 * wrong.
 */
export function TaxRecordForm({
  mode,
  initial,
  accounts = [],
  addedName = null,
  savedReceipt,
  pickReceipt,
  discardReceipt,
  receiptReading: receiptReadingClient = null,
  onViewReceipt,
  saving = false,
  error = null,
  offline = false,
  onSave,
  onSaveAndAddAnother,
  onTry,
  onInvalid,
  onCancel,
  onDelete,
  testID = "tax-record-form",
}: TaxRecordFormProps) {
  const theme = useTheme();
  // Adding only: an edit already holds figures the person saved.
  const receiptReading = mode === "add" ? receiptReadingClient : null;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [draft, setDraft] = useState<TaxRecordDraft>(initial);
  // The form as Flump last set it: a field that differs is the person's own, and a read receipt
  // leaves it alone.
  const untouched = useRef<TaxRecordDraft>(initial);
  const [amountText, setAmountText] = useState(() =>
    initial.amount === null ? "" : String(initial.amount),
  );
  // The date as the boxes read it: null while they do not make a real date.
  const [dateIso, setDateIso] = useState<string | null>(initial.date || null);
  const [dateBlank, setDateBlank] = useState(initial.date === "");
  const [endIso, setEndIso] = useState<string | null>(initial.endDate || null);
  const [endBlank, setEndBlank] = useState(!initial.endDate);
  const [tried, setTried] = useState(false);
  const receipt = useReceiptDraft({ savedReceipt, pickReceipt, discardReceipt });
  // A receipt is being read: saving waits for it, so the form's starting date and "monthly" are not
  // saved in place of the receipt's.
  const [readingReceipt, setReadingReceipt] = useState(false);
  const set = <K extends keyof TaxRecordDraft>(key: K, value: TaxRecordDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  // A record saved as PAYE salary keeps that category on offer; a new record never has it.
  const keptCategory = mode === "edit" ? initial.category : undefined;
  const categories = selectableCategories(draft.source, draft.type, keptCategory);
  const unlisted = !categories.some((c) => c.id === draft.category);
  const initialUnlisted = !selectableCategories(initial.source, initial.type, keptCategory).some(
    (c) => c.id === initial.category,
  );
  // "Category and notes" starts open when the saved record has notes or a category no list holds, so
  // neither is hidden. A read that leaves a category to check opens it too.
  const [detailsOpen, setDetailsOpen] = useState(initial.notes.trim() !== "" || initialUnlisted);
  const changeSourceOrType = (source: TaxSource, type: RecordType) => {
    const category = selectableCategories(source, type, keptCategory)[0]?.id ?? "";
    untouched.current = { ...untouched.current, category };
    setDraft((d) => ({
      ...d,
      source,
      type,
      category,
      // A link to an account that does not fit the new source is cleared.
      accountId: linkFits(source, d.accountId, accounts) ? d.accountId : null,
    }));
  };

  // The form as it stands. Text that is not an amount or a date counts as the person's own too.
  const entered = useMemo<TaxRecordDraft>(
    () => ({
      ...draft,
      amount: draft.amount === null && amountText.trim() !== "" ? Number.NaN : draft.amount,
      date: dateBlank ? "" : (dateIso ?? "unfinished"),
      endDate: endBlank ? "" : (endIso ?? "unfinished"),
    }),
    [draft, amountText, dateBlank, dateIso, endBlank, endIso],
  );
  const latest = useRef(entered);
  useEffect(() => {
    latest.current = entered;
  }, [entered]);
  const readSource = receiptSourceOf(draft);
  // First in the form when the record opens as one a receipt can fill in. It then stays put while
  // the source and type change.
  const receiptFirst = receiptReading !== null && receiptSourceOf(initial) !== null;

  /** Puts a read receipt into the form for the person to check. Returns the line that says so. */
  const onReceiptRead = (reading: ReceiptReading): string => {
    const before = latest.current;
    const result = fillFromReceipt(
      before,
      untouched.current,
      reading,
      categories.map((c) => c.id),
    );
    const { form } = result;
    untouched.current = result.untouched;
    setDraft((d) => ({
      ...d,
      name: form.name,
      category: form.category,
      frequency: form.frequency,
      amount: Object.is(form.amount, before.amount) ? d.amount : form.amount,
      date: form.date === before.date ? d.date : form.date,
      endDate: form.endDate === before.endDate ? d.endDate : form.endDate,
    }));
    if (!Object.is(form.amount, before.amount)) {
      setAmountText(form.amount === null ? "" : String(form.amount));
    }
    if (form.date !== before.date) {
      setDateIso(form.date || null);
      setDateBlank(form.date === "");
    }
    if (form.endDate !== before.endDate) {
      setEndIso(null);
      setEndBlank(true);
    }
    if (result.filled.includes("category") || result.blank.includes("category")) {
      setDetailsOpen(true);
    }
    return receiptFilledLine(result);
  };

  const linkable = linkableAccountsFor(draft.source, accounts);
  const linkedId =
    draft.accountId !== null && linkable.some((a) => a.id === draft.accountId)
      ? draft.accountId
      : NOT_LINKED;

  const nameError = draft.name.trim() === "" ? RECORD_FORM.nameMissing : null;
  const typed = amountProblem(draft.amount, amountText);
  // Web's rule: an amount above £0. A minus or text it cannot read says so in the account forms'
  // words, as the budget sheet does.
  const amountError = typed
    ? amountProblemMessage(typed, false)
    : draft.amount === null || draft.amount <= 0
      ? RECORD_FORM.amountMissing
      : null;
  // Web's two date errors: none given, or one outside the supported years (or not a real date).
  const dateError = dateBlank
    ? RECORD_FORM.dateMissing
    : dateIso === null || dateIso < EARLIEST_RECORD_DATE || dateIso > LATEST_RECORD_DATE
      ? DATE_RANGE_ERROR
      : null;
  // The end date is optional, but a half-typed one is never sent as "carries on": web's picker
  // cannot hold one, so the app says what the first date says for a date it cannot read.
  const endDateError =
    draft.frequency !== "one-off" && !endBlank && endIso === null ? DATE_RANGE_ERROR : null;
  const categoryError = unlisted ? RECORD_FORM.unlistedCategory : null;
  const invalid = nameError ?? amountError ?? dateError ?? endDateError ?? categoryError;
  const shown = (message: string | null) => (tried ? message : null);

  const submit = (send: TaxRecordFormProps["onSave"]) => {
    // Save waits while an image is made smaller or a receipt is read (web's `busy`).
    if (offline || saving || receipt.preparing || readingReceipt) {
      return;
    }
    onTry?.();
    setTried(true);
    if (invalid !== null || draft.amount === null || dateIso === null) {
      onInvalid?.();
      return;
    }
    send(
      {
        name: draft.name.trim(),
        source: draft.source,
        type: draft.type,
        category: draft.category,
        amount: draft.amount,
        date: dateIso,
        frequency: draft.frequency,
        endDate: draft.frequency === "one-off" ? "" : (endIso ?? ""),
        notes: draft.notes.trim(),
        accountId: linkedId === NOT_LINKED ? null : linkedId,
      },
      receipt.change,
    );
  };

  const categoryOptions = [
    ...(unlisted ? [{ value: draft.category, label: RECORD_FORM.chooseCategory }] : []),
    ...categories.map((c) => ({ value: c.id, label: categoryShortLabel(c) })),
  ];

  // Goes first or last: see `receiptFirst`.
  const receiptPart = (
    <ReceiptField
      draft={receipt}
      title={RECORD_FORM.receipt}
      saving={saving}
      offline={offline}
      onView={onViewReceipt}
      testID={`${testID}-receipt`}
    >
      {receiptReading && readSource && receipt.file ? (
        <ReceiptReader
          // Another file or source starts again, and drops a read of the one before.
          key={`${readSource} ${receipt.file.uri}`}
          client={receiptReading}
          file={receipt.file}
          source={readSource}
          offline={offline}
          disabled={saving || receipt.preparing}
          onReadingChange={setReadingReceipt}
          onRead={onReceiptRead}
        />
      ) : null}
    </ReceiptField>
  );

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {mode === "edit" ? RECORD_FORM.editTitle : RECORD_FORM.addType[draft.type]}
      </Text>
      <Text color="secondary">{RECORD_FORM.description}</Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {addedName ? (
        <InlineAlert
          haptic={false}
          tone="info"
          message={addedAnotherLine(addedName)}
          testID={`${testID}-added`}
        />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && invalid !== null ? (
        <InlineAlert haptic={false} message={FIX_FIELDS} testID={`${testID}-fix`} />
      ) : null}
      {receiptFirst ? receiptPart : null}
      <FormField
        label={RECORD_FORM.name}
        hint={RECORD_FORM.namePlaceholder}
        error={shown(nameError)}
      >
        <TextField
          value={draft.name}
          onChangeText={(name) => set("name", name)}
          accessibilityLabel={RECORD_FORM.name}
          autoComplete="off"
          testID={`${testID}-name`}
        />
      </FormField>
      <FormField
        label={RECORD_FORM.amount}
        hint={draft.frequency === "one-off" ? undefined : RECORD_FORM.perPayment}
        error={shown(amountError)}
      >
        <CurrencyInput
          value={draft.amount}
          onValueChange={(amount, text) => {
            set("amount", amount);
            setAmountText(text);
          }}
          accessibilityLabel={RECORD_FORM.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      <OptionList
        label={RECORD_FORM.frequency}
        options={FREQUENCY_OPTIONS}
        value={draft.frequency}
        variant="segmented"
        onChange={(frequency) => set("frequency", frequency)}
        testID={`${testID}-frequency`}
      />
      <FormField
        label={draft.frequency === "one-off" ? RECORD_FORM.date : RECORD_FORM.firstPayment}
        error={shown(dateError)}
      >
        <DateField
          label={draft.frequency === "one-off" ? RECORD_FORM.date : RECORD_FORM.firstPayment}
          value={draft.date}
          clearable={false}
          onValueChange={({ iso, blank }) => {
            setDateIso(iso);
            setDateBlank(blank);
          }}
          testID={`${testID}-date`}
        />
      </FormField>
      {draft.frequency === "one-off" ? null : (
        <FormField
          label={RECORD_FORM.endDate}
          hint={RECORD_FORM.endDateHint}
          error={shown(endDateError)}
        >
          <DateField
            label={RECORD_FORM.endDate}
            value={draft.endDate}
            onValueChange={({ iso, blank }) => {
              setEndIso(iso);
              setEndBlank(blank);
            }}
            testID={`${testID}-end-date`}
          />
        </FormField>
      )}
      <OptionList
        label={RECORD_FORM.source}
        options={SOURCE_OPTIONS}
        value={draft.source}
        onChange={(source) => changeSourceOrType(source, draft.type)}
        testID={`${testID}-source`}
      />
      <OptionList
        label={RECORD_FORM.type}
        options={TYPE_OPTIONS}
        value={draft.type}
        variant="segmented"
        onChange={(type) => changeSourceOrType(draft.source, type)}
        testID={`${testID}-type`}
      />
      {linkable.length > 0 ? (
        <FormField
          label={RECORD_FORM.linkedAccount}
          hint={
            draft.source === "rental" ? RECORD_FORM.linkedRentalHint : RECORD_FORM.linkedSavingsHint
          }
        >
          <SelectField
            label={RECORD_FORM.linkedAccount}
            options={[
              { value: NOT_LINKED, label: RECORD_FORM.notLinked },
              ...linkable.map((a) => ({
                value: a.id,
                label: a.name?.trim() || RECORD_FORM.unnamedAccount,
              })),
            ]}
            value={linkedId}
            onChange={(id) => set("accountId", id === NOT_LINKED ? null : id)}
            testID={`${testID}-linked-account`}
          />
        </FormField>
      ) : null}
      <CollapsibleDrawer
        label={RECORD_FORM.categoryAndNotes}
        openLabel={RECORD_FORM.categoryAndNotes}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        testID={`${testID}-details`}
      >
        <OptionList
          label={RECORD_FORM.category}
          hint={categoryHint(draft.category)}
          options={categoryOptions}
          value={draft.category}
          onChange={(category) => set("category", category)}
          testID={`${testID}-category`}
        />
        {tried && categoryError ? (
          <InlineAlert haptic={false} message={categoryError} testID={`${testID}-category-error`} />
        ) : null}
        <FormField label={RECORD_FORM.notes}>
          <TextField
            value={draft.notes}
            onChangeText={(notes) => set("notes", notes)}
            accessibilityLabel={RECORD_FORM.notes}
            autoComplete="off"
            testID={`${testID}-notes`}
          />
        </FormField>
      </CollapsibleDrawer>
      {receiptFirst ? null : receiptPart}
      <View style={styles.actions}>
        <Button
          label={mode === "edit" ? RECORD_FORM.save : RECORD_FORM.addType[draft.type]}
          pending={saving || receipt.preparing || readingReceipt}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={() => submit(onSave)}
        />
        {mode === "add" && onSaveAndAddAnother ? (
          <Button
            label={RECORD_FORM.addAnother}
            variant="outline"
            disabled={offline || saving || receipt.preparing || readingReceipt}
            testID={`${testID}-save-another`}
            onPress={() => submit(onSaveAndAddAnother)}
          />
        ) : null}
        <Button
          label={RECORD_FORM.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
        {mode === "edit" && onDelete ? (
          <Button
            label={RECORD_FORM.delete}
            variant="dangerSubtle"
            disabled={saving || offline}
            testID={`${testID}-delete`}
            onPress={onDelete}
          />
        ) : null}
      </View>
    </View>
  );
}
