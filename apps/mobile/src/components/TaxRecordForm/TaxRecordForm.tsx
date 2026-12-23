import type { ReceiptReading } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import { fillFromReceipt, receiptFilledLine, receiptSourceOf } from "@flump/copy/receiptReading";
import {
  categoryHint,
  categoryShortLabel,
  FREQUENCY_OPTIONS,
  RECEIPT,
  RECORD_FORM,
  recordDateRangeError,
  SOURCE_OPTIONS,
  TYPE_OPTIONS,
} from "@flump/copy/selfAssessment";
import {
  getCategoriesForSource,
  SUPPORTED_UK_TAX_YEARS,
} from "@flump/finance-engine/self-assessment";
import type { TaxSource } from "@flump/finance-engine/self-assessment";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import type { ReadyReceipt, ReceiptSource } from "../../data/receiptFiles";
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
import { ReceiptReader } from "../ReceiptReader/ReceiptReader";
import { ReceiptSourceSheet } from "../ReceiptSourceSheet/ReceiptSourceSheet";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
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
}

/** A link to a page the app does not have (a receipt, linking an account), saying where it goes. */
interface TaxRecordFormLink {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  testID?: string;
}

/** A saved record's receipt, as the list read gives it. */
interface SavedReceipt {
  name: string;
  mimeType: string | null;
}

/** What a receipt pick gave the form: a file ready to send, a refusal in web's words, or nothing. */
export type ReceiptPick =
  | { kind: "ready"; file: ReadyReceipt }
  | { kind: "refused"; error: string }
  | { kind: "cancelled" };

/** What the save does with the receipt: keep the stored one, remove it, or send a new file. */
export type ReceiptChange =
  | { kind: "keep" }
  | { kind: "clear" }
  | { kind: "upload"; file: ReadyReceipt };

/** The receipt part's state: the saved file, a newly chosen one, or none (removed, or never). */
type ReceiptDraft =
  | { kind: "saved"; receipt: SavedReceipt }
  | { kind: "chosen"; file: ReadyReceipt }
  | { kind: "none"; cleared: boolean };

export interface TaxRecordFormProps {
  mode: "add" | "edit";
  initial: TaxRecordDraft;
  /**
   * The account the saved record is linked to, by name, or null. Shown read-only: the phone never
   * changes a link (decision 6), and the save leaves it as it is.
   */
  linkedAccount?: string | null;
  /** Links to the website for what the app does not do (linking an account). */
  elsewhere?: ReadonlyArray<TaxRecordFormLink>;
  /** Edit only: the record's stored receipt, or null. */
  savedReceipt?: SavedReceipt | null;
  /**
   * Opens the camera, the photo library or the file picker and gets the file ready (an image made
   * smaller). Without it the form has no receipt part (a build without the pickers).
   */
  pickReceipt?: (source: ReceiptSource) => Promise<ReceiptPick>;
  /**
   * Removes a chosen file and the picker's copy it was made from. The form calls it when a chosen
   * file is replaced or removed, a pick ends after the form is gone or a newer pick won, and when
   * the form closes (a file already sent is removed by the screen too; removing twice is fine).
   */
  discardReceipt?: (file: ReadyReceipt) => void;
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
 * A saved account link is shown, never changed. Under the notes, the receipt (optional), as web's:
 * add one from the camera, the photos or the files, see its name, replace or remove it, and view
 * the stored one. While receipts can be read, a new expense starts with its receipt, and a press
 * fills in the rest for the person to check. It saves nothing itself: the screen sends the change and passes back what went
 * wrong.
 */
export function TaxRecordForm({
  mode,
  initial,
  linkedAccount = null,
  elsewhere = [],
  savedReceipt = null,
  pickReceipt,
  discardReceipt,
  receiptReading: receiptReadingClient = null,
  onViewReceipt,
  saving = false,
  error = null,
  offline = false,
  onSave,
  onTry,
  onInvalid,
  onCancel,
  onDelete,
  testID = "tax-record-form",
}: TaxRecordFormProps) {
  const theme = useTheme();
  const markEdited = useMarkSheetEdited();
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
  const [receipt, setReceipt] = useState<ReceiptDraft>(() =>
    savedReceipt ? { kind: "saved", receipt: savedReceipt } : { kind: "none", cleared: false },
  );
  const [choosing, setChoosing] = useState(false);
  // Losing the connection closes the choice for good: it must not reopen by itself later.
  if (offline && choosing) {
    setChoosing(false);
  }
  const [preparing, setPreparing] = useState(false);
  // A receipt is being read: saving waits for it, so the form's starting date and "monthly" are not
  // saved in place of the receipt's.
  const [readingReceipt, setReadingReceipt] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  // A newer pick wins: an older one still shrinking is dropped when it ends (web's `receiptPick`).
  const receiptPick = useRef(0);
  // The file the person chose, whatever the state shows: what is let go when it goes or the form does.
  const chosen = useRef<ReadyReceipt | null>(null);
  const discardRef = useRef(discardReceipt);
  useEffect(() => {
    discardRef.current = discardReceipt;
  }, [discardReceipt]);
  useEffect(
    () => () => {
      // Closed without a result to use: a pick still shrinking is dropped, the chosen file goes.
      receiptPick.current += 1;
      if (chosen.current) {
        discardRef.current?.(chosen.current);
        chosen.current = null;
      }
    },
    [],
  );
  const holdChosen = (file: ReadyReceipt | null) => {
    const previous = chosen.current;
    chosen.current = file;
    if (previous) {
      discardReceipt?.(previous);
    }
  };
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
    setDraft((d) => ({ ...d, source, type, category }));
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

  const pick = async (source: ReceiptSource) => {
    if (!pickReceipt) {
      return;
    }
    receiptPick.current += 1;
    const current = receiptPick.current;
    setReceiptError(null);
    setPreparing(true);
    // From here, not once it is ready: a sheet closed meanwhile would lose the photo.
    markEdited();
    let result: ReceiptPick;
    try {
      result = await pickReceipt(source);
    } catch {
      result = { kind: "refused", error: RECEIPT.imageReadError };
    }
    if (current !== receiptPick.current) {
      // A newer pick won, the file was removed or the form closed: nothing uses this file.
      if (result.kind === "ready") {
        discardReceipt?.(result.file);
      }
      return;
    }
    setPreparing(false);
    if (result.kind === "refused") {
      setReceiptError(result.error);
    } else if (result.kind === "ready") {
      holdChosen(result.file);
      setReceipt({ kind: "chosen", file: result.file });
    }
  };

  const removeReceipt = () => {
    markEdited();
    receiptPick.current += 1;
    setPreparing(false);
    setReceiptError(null);
    holdChosen(null);
    setReceipt({ kind: "none", cleared: savedReceipt !== null });
  };

  const receiptChange = (): ReceiptChange =>
    receipt.kind === "chosen"
      ? { kind: "upload", file: receipt.file }
      : receipt.kind === "none" && receipt.cleared
        ? { kind: "clear" }
        : { kind: "keep" };

  const submit = () => {
    // Save waits while an image is made smaller or a receipt is read (web's `busy`).
    if (offline || saving || preparing || readingReceipt) {
      return;
    }
    onTry?.();
    setTried(true);
    if (invalid !== null || draft.amount === null || dateIso === null) {
      onInvalid?.();
      return;
    }
    onSave(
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
      },
      receiptChange(),
    );
  };

  const categoryOptions = [
    ...(unlisted ? [{ value: draft.category, label: RECORD_FORM.chooseCategory }] : []),
    ...categories.map((c) => ({ value: c.id, label: categoryShortLabel(c) })),
  ];
  const linkable = draft.source === "rental" || draft.source === "savings";

  // Goes first or last: see `receiptFirst`.
  const receiptPart = pickReceipt ? (
    <View style={styles.receipt} testID={`${testID}-receipt`}>
      <Text textStyle="label.md" accessibilityRole="header">
        {RECORD_FORM.receipt}
      </Text>
      <Text color="secondary">{RECEIPT.hint}</Text>
      {receipt.kind === "none" ? (
        <Button
          label={RECEIPT.add}
          variant="secondary"
          style={styles.link}
          pending={preparing}
          disabled={offline || saving}
          testID={`${testID}-receipt-add`}
          onPress={() => setChoosing(true)}
        />
      ) : (
        <View style={styles.receiptActions}>
          <Text testID={`${testID}-receipt-name`}>
            {receipt.kind === "saved" ? receipt.receipt.name : receipt.file.name}
          </Text>
          {receipt.kind === "saved" && onViewReceipt ? (
            <Button
              label={RECEIPT.view}
              variant="secondary"
              style={styles.link}
              testID={`${testID}-receipt-view`}
              onPress={onViewReceipt}
            />
          ) : null}
          <Button
            label={RECEIPT.replace}
            variant="secondary"
            style={styles.link}
            pending={preparing}
            disabled={offline || saving}
            testID={`${testID}-receipt-replace`}
            onPress={() => setChoosing(true)}
          />
          <Button
            label={RECEIPT.remove}
            variant="dangerSubtle"
            style={styles.link}
            disabled={offline || saving}
            testID={`${testID}-receipt-remove`}
            onPress={removeReceipt}
          />
        </View>
      )}
      {receiptReading && readSource && receipt.kind === "chosen" ? (
        <ReceiptReader
          // Another file or source starts again, and drops a read of the one before.
          key={`${readSource} ${receipt.file.uri}`}
          client={receiptReading}
          file={receipt.file}
          source={readSource}
          offline={offline}
          disabled={saving || preparing}
          onReadingChange={setReadingReceipt}
          onRead={onReceiptRead}
        />
      ) : null}
      <ReceiptSourceSheet
        visible={choosing}
        onClose={() => setChoosing(false)}
        onChoose={(source) => void pick(source)}
        testID={`${testID}-receipt-source`}
      />
      {/* Always present, so a screen reader hears its text change (web's output). */}
      <Text color="secondary" accessibilityLiveRegion="polite" testID={`${testID}-receipt-status`}>
        {preparing ? RECEIPT.preparing : ""}
      </Text>
      {receiptError ? (
        <InlineAlert message={receiptError} testID={`${testID}-receipt-error`} />
      ) : null}
    </View>
  ) : null;

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {mode === "edit" ? RECORD_FORM.editTitle : RECORD_FORM.addType[draft.type]}
      </Text>
      <Text color="secondary">{RECORD_FORM.description}</Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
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
      {linkable && linkedAccount !== null ? (
        <View
          accessible
          accessibilityLabel={`${RECORD_FORM.linkedAccount}, ${linkedAccount}`}
          style={styles.readOnly}
          testID={`${testID}-linked-account`}
        >
          <Text textStyle="label.md">{RECORD_FORM.linkedAccount}</Text>
          <Text color="secondary">{linkedAccount}</Text>
        </View>
      ) : null}
      {elsewhere.map((link) => (
        <Button
          key={link.label}
          label={link.label}
          accessibilityLabel={link.accessibilityLabel}
          variant="link"
          size="sm"
          accessibilityRole="link"
          style={styles.link}
          testID={link.testID}
          onPress={link.onPress}
        />
      ))}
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
          pending={saving || preparing || readingReceipt}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={submit}
        />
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
