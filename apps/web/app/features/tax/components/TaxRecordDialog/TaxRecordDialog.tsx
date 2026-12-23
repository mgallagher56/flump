import { TAX_RECORD_TYPES } from "@flump/api-contract";
import type { ReceiptReading } from "@flump/api-contract";
import { fillFromReceipt, receiptFilledLine, receiptSourceOf } from "@flump/copy/receiptReading";
import {
  categoryHint,
  RECEIPT,
  RECORD_FORM,
  recordDateRangeError,
} from "@flump/copy/selfAssessment";
import { SUPPORTED_UK_TAX_YEARS } from "@flump/finance-engine";
import type { TaxRecord, TaxSource } from "@flump/finance-engine";
import { Camera, FileText, Folder, Image as ImageIcon, Upload } from "@flump/icons/web";
import {
  Button,
  CollapsibleDrawer,
  CurrencyInput,
  controlProps,
  DatePicker,
  Dialog,
  FormActions,
  FormField,
  Icon,
  Select,
  TextInput,
} from "@repo/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ChangeEvent, FC, FormEvent } from "react";
import { prepareReceiptFile, RECEIPT_ACCEPT, RECEIPT_HINT } from "~/containers/tax/receipt-file";
import { oneOf, optionValue } from "~/utils/optionValue";
import type { DriveReceiptsConfig } from "../../driveReceipts";
import { isDriveFileId } from "../../driveReceipts";
import { chooseDriveReceipt } from "../../googleDrivePicker";
import { linkableAccountsFor, linkFits } from "../../linkedAccounts";
import type { TaxAccount } from "../../linkedAccounts";
import type { ReceiptReadingClient } from "../../receiptReading";
import {
  categoryShortLabel,
  FREQUENCY_OPTIONS,
  SOURCE_OPTIONS,
  selectableCategories,
  TYPE_OPTIONS,
} from "../../tax-labels";
import { ReceiptReader } from "../ReceiptReader/ReceiptReader";
import {
  anotherRow,
  fieldRow,
  form,
  moreDetails,
  receiptBox,
  receiptChosen,
  receiptHint,
  receiptLabel,
  receiptName,
  savedLine,
  saveErrorText,
  uploadLabel,
  uploadRow,
} from "./TaxRecordDialog.styles";

export interface TaxRecordDraft {
  name: string;
  source: TaxSource;
  type: "income" | "expense";
  category: string;
  /** `null` while the field is empty; never coerced to 0. */
  amount: number | null;
  date: string;
  frequency: TaxRecord["frequency"];
  endDate: string;
  notes: string;
  receiptFilename: string | null;
  receiptMimeType: string | null;
  /**
   * A newly chosen file only, ready to upload (an image already made smaller); stored receipts
   * are fetched from the receipt route.
   */
  receiptFile: File | null;
  /** The user removed a stored receipt. */
  receiptCleared: boolean;
  /**
   * The Google Drive file `receiptFile` was copied from, sent with it so the record can link back
   * to the original; null or missing for a file from the device.
   */
  receiptDriveFileId?: string | null;
  /** The account the record describes (slice 7), or null when not linked. */
  accountId?: string | null;
}

export interface TaxRecordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "add" | "edit";
  initial: TaxRecordDraft;
  onSave: (draft: TaxRecordDraft) => void;
  /** Why the last save failed, shown inside the dialog (the page behind a modal is hidden). */
  saveError?: string | null;
  /** The user's accounts, for the "Linked account" choice on rental and savings records. */
  accounts?: ReadonlyArray<TaxAccount>;
  /**
   * Adding only: saves this record and keeps the dialog open for the next one (E38 S2). The
   * caller then passes a fresh `initial` and `savedName`; the dialog moves the focus to the first field.
   */
  onSaveAndAddAnother?: (draft: TaxRecordDraft) => void;
  /** The record just saved with "Add and start another", said quietly at the top of the form. */
  savedName?: string | null;
  /** Counts saves made with "Add and start another", so the same name is said again. */
  savedCount?: number;
  /** A save is on its way: both add buttons wait, so a second press cannot add the record twice. */
  pending?: boolean;
  /**
   * The Google Drive Picker config, when "Choose from Google Drive" is offered (the
   * `driveReceipts` flag is on and the config is set); null or missing leaves it out.
   */
  driveReceipts?: DriveReceiptsConfig | null;
  /**
   * The receipt reading calls, when "Fill in from receipt" is offered on a new expense (the
   * `receiptReading` flag is on); null or missing leaves it out.
   */
  receiptReading?: ReceiptReadingClient | null;
}

/** The Name field's id, so the focus can return to it for the next record. */
const NAME_FIELD_ID = "tax-record-name";
const RECEIPT_UPLOAD_ID = "tax-receipt-upload";
const RECEIPT_REMOVE_ID = "tax-receipt-remove";
const RECEIPT_ERROR_ID = "tax-receipt-error";
const RECEIPT_DRIVE_ID = "tax-receipt-drive";

type Errors = Partial<Record<"name" | "amount" | "date" | "receipt" | "category", string>>;

// The page lists records by tax year and offers only the years the engine supports, so a record
// dated outside them could be saved and then never shown. Its date must fall inside them.
const firstStart = Number(SUPPORTED_UK_TAX_YEARS[0].slice(0, 4));
const lastStart = Number(SUPPORTED_UK_TAX_YEARS.at(-1).slice(0, 4));
/** The first and last days of the supported tax years, as ISO dates. */
const EARLIEST_RECORD_DATE = `${firstStart}-04-06`;
const LATEST_RECORD_DATE = `${lastStart + 1}-04-05`;
export const RECORD_DATE_RANGE_ERROR = recordDateRangeError(firstStart, lastStart + 1);

const validate = (draft: TaxRecordDraft): Errors => {
  const errors: Errors = {};
  if (!draft.name.trim()) {
    errors.name = RECORD_FORM.nameMissing;
  }
  if (draft.amount === null || draft.amount <= 0) {
    errors.amount = RECORD_FORM.amountMissing;
  }
  if (!draft.date) {
    errors.date = RECORD_FORM.dateMissing;
  } else if (draft.date < EARLIEST_RECORD_DATE || draft.date > LATEST_RECORD_DATE) {
    errors.date = RECORD_DATE_RANGE_ERROR;
  }
  return errors;
};

/** Add or edit one tax record. Holds the draft; the container builds the submitted payload. */
export const TaxRecordDialog: FC<TaxRecordDialogProps> = ({
  open,
  onOpenChange,
  mode,
  initial,
  onSave,
  saveError,
  accounts = [],
  onSaveAndAddAnother,
  savedName,
  savedCount = 0,
  pending = false,
  driveReceipts = null,
  receiptReading: receiptReadingClient = null,
}) => {
  // Adding only: an edit already holds figures the person saved.
  const receiptReading = mode === "add" ? receiptReadingClient : null;
  const [draft, setDraft] = useState<TaxRecordDraft>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [lastInitial, setLastInitial] = useState(initial);
  // A chosen image is being made smaller: saving waits for it.
  const [preparingReceipt, setPreparingReceipt] = useState(false);
  // "Choose from Google Drive" is under way (Google's windows, then the copy): no second press.
  const [choosingFromDrive, setChoosingFromDrive] = useState(false);
  // The Picker is on screen: the dialog steps aside, since a modal dialog keeps the focus and the
  // pointer to itself and the Picker is a window of Google's drawn outside it. The draft is kept
  // here, so the dialog comes back as it was, with the chosen file. It comes back when the copy
  // starts, or with the outcome of a pick that copied nothing.
  const [pickerOpen, setPickerOpen] = useState(false);
  // A receipt is being read: saving waits for it, so the form's starting date and "monthly" are not
  // saved in place of the receipt's.
  const [readingReceipt, setReadingReceipt] = useState(false);
  const busy = pending || preparingReceipt || readingReceipt;
  // Set by "Add and start another": when the next blank record arrives, its first field takes the focus.
  const focusFirstNext = useRef(false);
  // Counts file picks: a result that arrives after a later pick (or a reset) is dropped.
  const receiptPick = useRef(0);
  // Where focus goes once the receipt part has redrawn: "Remove receipt" or "Upload a file".
  const receiptFocus = useRef<"remove" | "upload" | null>(null);
  // Set when a Drive pick ends with no file (cancelled or failed): focus goes back to "Choose
  // from Google Drive", where the receipt's error is read out with it.
  const focusDriveNext = useRef(false);
  // What had focus when the dialog opened, kept through the Picker's hide and show, so closing
  // the dialog still returns focus there (the dialog's own record of it starts again on each show).
  const opener = useRef<HTMLElement | null>(null);

  // The draft as it is now, and as Flump last set it: a field that differs is the person's own, and
  // a read receipt leaves it alone.
  const latestDraft = useRef(draft);
  const untouchedDraft = useRef(initial);
  useEffect(() => {
    latestDraft.current = draft;
  }, [draft]);
  // Counts reads that left a category to check, each of which opens "Category and notes".
  const [categoryToCheck, setCategoryToCheck] = useState(0);

  // Reset when the dialog is reopened for a different record.
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setDraft(initial);
    setErrors({});
    setPreparingReceipt(false);
    setChoosingFromDrive(false);
    setPickerOpen(false);
  }

  // A reset drops any file still being prepared for the record before.
  useEffect(() => {
    receiptPick.current += 1;
    untouchedDraft.current = initial;
  }, [initial]);

  const set = <K extends keyof TaxRecordDraft>(key: K, value: TaxRecordDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  // A record saved as PAYE salary keeps that category on offer; a new record never has it.
  const keptCategory = mode === "edit" ? initial.category : undefined;
  const changeSourceOrType = (source: TaxSource, type: "income" | "expense") => {
    const category = selectableCategories(source, type, keptCategory)[0]?.id ?? "";
    untouchedDraft.current = { ...untouchedDraft.current, category };
    setDraft((d) => ({
      ...d,
      source,
      type,
      category,
      // A link to an account that does not fit the new source is cleared.
      accountId: linkFits(source, d.accountId, accounts) ? d.accountId : null,
    }));
  };

  const categories = selectableCategories(draft.source, draft.type, keptCategory);
  const linkable = linkableAccountsFor(draft.source, accounts);
  const linkedAccountId = linkFits(draft.source, draft.accountId, accounts) ? draft.accountId : "";

  /**
   * Gets a chosen file ready (the one path for the device and for Google Drive: the same type,
   * name and size checks, and images made smaller) and makes it the draft's receipt. A refusal is
   * shown in the receipt's error and keeps none. `pick` is this choice's number: a result that
   * arrives after a later choice (or a reset) is dropped. Returns whether the file was kept.
   */
  const acceptReceipt = async (
    file: File,
    driveFileId: string | null,
    pick: number,
  ): Promise<boolean | null> => {
    setPreparingReceipt(true);
    const prepared = await prepareReceiptFile(file);
    if (pick !== receiptPick.current) {
      return null;
    }
    setPreparingReceipt(false);
    if (prepared.kind === "refused") {
      const { error } = prepared;
      setErrors((x) => ({ ...x, receipt: error }));
      return false;
    }
    const { file: ready } = prepared;
    receiptFocus.current = "remove";
    setDraft((d) => ({
      ...d,
      receiptFilename: ready.name,
      receiptMimeType: ready.type,
      receiptFile: ready,
      receiptCleared: false,
      // A file from the device clears any Drive file an earlier choice came from.
      receiptDriveFileId: driveFileId,
    }));
    return true;
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    receiptPick.current += 1;
    setErrors((x) => ({ ...x, receipt: undefined }));
    const kept = await acceptReceipt(file, null, receiptPick.current);
    if (kept === false) {
      input.value = "";
    }
  };

  const onChooseFromDrive = async () => {
    if (!driveReceipts || choosingFromDrive || preparingReceipt) {
      return;
    }
    receiptPick.current += 1;
    const pick = receiptPick.current;
    setErrors((x) => ({ ...x, receipt: undefined }));
    setChoosingFromDrive(true);
    const result = await chooseDriveReceipt(driveReceipts, {
      onPickerOpen: () => setPickerOpen(true),
      onCopying: () => {
        if (pick === receiptPick.current) {
          setPickerOpen(false);
          setPreparingReceipt(true);
        }
      },
    });
    if (pick !== receiptPick.current) {
      return;
    }
    // Shown again in the same render that enables "Choose from Google Drive", so it can take focus.
    focusDriveNext.current = result.kind !== "picked";
    setPickerOpen(false);
    setChoosingFromDrive(false);
    if (result.kind === "cancelled") {
      setPreparingReceipt(false);
      return;
    }
    if (result.kind === "failed") {
      const { error } = result;
      setPreparingReceipt(false);
      setErrors((x) => ({ ...x, receipt: error }));
      return;
    }
    // Checked again here: only an id of a Drive file's shape is ever sent on.
    const driveFileId = isDriveFileId(result.driveFileId) ? result.driveFileId : null;
    await acceptReceipt(result.file, driveFileId, pick);
  };

  const readSource = receiptSourceOf(draft);
  // First in the form when the record opens as one a receipt can fill in. It then stays put while
  // the source and type change, so the chosen file is not lost.
  const receiptFirst = receiptReading !== null && receiptSourceOf(initial) !== null;

  /** Puts a read receipt into the form for the person to check. Returns the line that says so. */
  const onReceiptRead = (reading: ReceiptReading): string => {
    const result = fillFromReceipt(
      latestDraft.current,
      untouchedDraft.current,
      reading,
      categories.map((c) => c.id),
    );
    untouchedDraft.current = result.untouched;
    setDraft(result.form);
    setErrors((x) => ({
      ...x,
      ...Object.fromEntries(result.filled.map((field) => [field, undefined])),
    }));
    if (result.filled.includes("category") || result.blank.includes("category")) {
      setCategoryToCheck((n) => n + 1);
    }
    return receiptFilledLine(result);
  };

  const clearReceipt = () => {
    receiptFocus.current = "upload";
    setDraft((d) => ({
      ...d,
      receiptFilename: null,
      receiptMimeType: null,
      receiptFile: null,
      receiptCleared: true,
      receiptDriveFileId: null,
    }));
  };

  // After a file is accepted, focus moves to "Remove receipt"; after removing, to "Upload a file".
  useEffect(() => {
    const target = receiptFocus.current;
    receiptFocus.current = null;
    if (target) {
      document.getElementById(target === "remove" ? RECEIPT_REMOVE_ID : RECEIPT_UPLOAD_ID)?.focus();
    }
  }, [draft.receiptFilename]);

  // A Drive pick that ended with no file while the dialog stayed up (Google's sign-in window, or a
  // failed copy): "Choose from Google Drive" is enabled again, so focus returns to it. When the
  // dialog is shown again instead, `initialFocus` below does this as it opens.
  useEffect(() => {
    if (!focusDriveNext.current || pickerOpen || choosingFromDrive || preparingReceipt) {
      return;
    }
    const button = document.getElementById(RECEIPT_DRIVE_ID);
    if (button) {
      focusDriveNext.current = false;
      button.focus();
    }
  }, [pickerOpen, choosingFromDrive, preparingReceipt]);

  // Read as the dialog opens, before it moves focus inside. The Picker's hide and show leaves
  // `open` as it is, so it is not read again then; nor on close, when the dialog still needs it.
  useLayoutEffect(() => {
    if (open) {
      const active = document.activeElement;
      opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
    }
  }, [open]);

  /** The draft to save, or null (with the errors shown) when it is not complete. */
  const checked = (): TaxRecordDraft | null => {
    const found = validate(draft);
    if (!categories.some((c) => c.id === draft.category)) {
      found.category = RECORD_FORM.unlistedCategory;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return null;
    }
    return { ...draft, accountId: linkedAccountId || null };
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) {
      return;
    }
    focusFirstNext.current = false;
    const ready = checked();
    if (ready) {
      onSave(ready);
    }
  };

  const saveAndAddAnother = () => {
    if (busy) {
      return;
    }
    const ready = checked();
    if (!ready || !onSaveAndAddAnother) {
      return;
    }
    focusFirstNext.current = true;
    onSaveAndAddAnother(ready);
  };

  // The next blank record has arrived after "Add and start another": start it at its first field.
  useEffect(() => {
    if (!focusFirstNext.current || !savedName) {
      return;
    }
    focusFirstNext.current = false;
    document.getElementById(receiptFirst ? RECEIPT_UPLOAD_ID : NAME_FIELD_ID)?.focus();
  }, [savedName, lastInitial, receiptFirst]);

  const isPdf = draft.receiptMimeType?.includes("pdf");
  const receiptDescribedBy = errors.receipt
    ? `tax-receipt-label ${RECEIPT_ERROR_ID}`
    : "tax-receipt-label";
  // Open "Category and notes" when editing a record that already has notes, so they are never hidden.
  // Also open it when the saved category is not on the list, so its error is never hidden.
  const initialUnlisted = !selectableCategories(initial.source, initial.type, keptCategory).some(
    (c) => c.id === initial.category,
  );
  const hasDetails = initial.notes.trim() !== "" || initialUnlisted;
  const draftUnlisted = !categories.some((c) => c.id === draft.category);

  // Goes first or last: see `receiptFirst`.
  const receiptPart = (
    <div className={receiptBox()}>
      <span className={receiptLabel()} id="tax-receipt-label">
        {RECORD_FORM.receipt}
      </span>
      <p className={receiptHint()}>{RECEIPT_HINT}</p>
      {draft.receiptFilename ? (
        <div className={receiptChosen()}>
          <span className={receiptName()}>
            <Icon icon={isPdf ? FileText : ImageIcon} size="sm" />
            <span>{draft.receiptFilename}</span>
          </span>
          <Button
            id={RECEIPT_REMOVE_ID}
            size="sm"
            type="button"
            variant="dangerSubtle"
            onClick={clearReceipt}
          >
            {RECEIPT.remove}
          </Button>
        </div>
      ) : (
        <div className={uploadRow()}>
          <label className={uploadLabel()}>
            <Icon icon={Upload} size="sm" />
            Upload a file
            <input
              accept={RECEIPT_ACCEPT}
              aria-describedby={receiptDescribedBy}
              aria-invalid={errors.receipt ? true : undefined}
              disabled={preparingReceipt || choosingFromDrive}
              id={RECEIPT_UPLOAD_ID}
              type="file"
              onChange={(e) => void onFile(e)}
            />
          </label>
          <label className={uploadLabel()}>
            <Icon icon={Camera} size="sm" />
            {RECEIPT.takePhoto}
            <input
              accept={RECEIPT_ACCEPT}
              aria-describedby={receiptDescribedBy}
              aria-invalid={errors.receipt ? true : undefined}
              capture="environment"
              disabled={preparingReceipt || choosingFromDrive}
              type="file"
              onChange={(e) => void onFile(e)}
            />
          </label>
          {driveReceipts ? (
            <button
              aria-describedby={receiptDescribedBy}
              className={uploadLabel()}
              disabled={preparingReceipt || choosingFromDrive}
              id={RECEIPT_DRIVE_ID}
              type="button"
              onClick={() => void onChooseFromDrive()}
            >
              <Icon icon={Folder} size="sm" />
              {RECEIPT.chooseFromDrive}
            </button>
          ) : null}
        </div>
      )}
      {receiptReading && draft.receiptFile && readSource ? (
        <ReceiptReader
          key={readSource}
          client={receiptReading}
          file={draft.receiptFile}
          source={readSource}
          onRead={onReceiptRead}
          onReadingChange={setReadingReceipt}
        />
      ) : null}
      {/* Always present, so a screen reader hears its text change. */}
      <output className={receiptHint()}>{preparingReceipt ? RECEIPT.preparing : ""}</output>
      {errors.receipt ? (
        <p className={receiptHint()} id={RECEIPT_ERROR_ID} role="alert">
          {errors.receipt}
        </p>
      ) : null}
    </div>
  );

  return (
    <Dialog
      open={open && !pickerOpen}
      onOpenChange={onOpenChange}
      initialFocus={() => {
        if (!focusDriveNext.current) {
          return null;
        }
        focusDriveNext.current = false;
        return document.getElementById(RECEIPT_DRIVE_ID);
      }}
      returnFocusTo={() => opener.current}
      size="md"
      title={mode === "edit" ? RECORD_FORM.editTitle : RECORD_FORM.addType[draft.type]}
      description={RECORD_FORM.description}
      id="tax-record-dialog"
    >
      <form className={form()} noValidate onSubmit={submit}>
        {/* Always on the page while adding, so a screen reader hears each new line said into it. */}
        {mode === "add" ? (
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
          <p className={savedLine()} role="status">
            {savedName ? (
              <span key={savedCount}>{`${savedName} added. Add the next record.`}</span>
            ) : null}
          </p>
        ) : null}
        {receiptFirst ? receiptPart : null}
        {/* Amount comes straight after the name; category and notes wait under a toggle named for them. */}
        <FormField id={NAME_FIELD_ID} label={RECORD_FORM.name} required error={errors.name}>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              autoComplete="off"
              placeholder={RECORD_FORM.namePlaceholder}
              value={draft.name}
              onChange={(e) => set("name", e.target.value)}
            />
          )}
        </FormField>
        <div className={fieldRow()}>
          <FormField
            label={RECORD_FORM.amount}
            required
            error={errors.amount}
            hint={draft.frequency === "one-off" ? undefined : RECORD_FORM.perPayment}
          >
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                value={draft.amount}
                onValueChange={(v) => set("amount", v)}
              />
            )}
          </FormField>
          <FormField label={RECORD_FORM.frequency}>
            {(field) => (
              <Select
                id={field.id}
                aria-describedby={field.describedBy}
                value={draft.frequency}
                onChange={(e) => {
                  const frequency = optionValue(FREQUENCY_OPTIONS, e.target.value);
                  if (frequency) {
                    set("frequency", frequency);
                  }
                }}
              >
                {FREQUENCY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </div>
        <div className={fieldRow()}>
          <FormField
            label={draft.frequency === "one-off" ? RECORD_FORM.date : RECORD_FORM.firstPayment}
            required
            error={errors.date}
          >
            {(field) => (
              <DatePicker
                {...controlProps(field)}
                clearable={false}
                max={LATEST_RECORD_DATE}
                min={EARLIEST_RECORD_DATE}
                value={draft.date}
                onValueChange={(next) => set("date", next)}
              />
            )}
          </FormField>
          {draft.frequency !== "one-off" ? (
            <FormField label={RECORD_FORM.endDate} hint={RECORD_FORM.endDateHint}>
              {(field) => (
                <DatePicker
                  {...controlProps(field)}
                  value={draft.endDate}
                  onValueChange={(next) => set("endDate", next)}
                />
              )}
            </FormField>
          ) : null}
        </div>
        <div className={fieldRow()}>
          <FormField label={RECORD_FORM.source}>
            {(field) => (
              <Select
                id={field.id}
                aria-describedby={field.describedBy}
                value={draft.source}
                onChange={(e) => {
                  const source = optionValue(SOURCE_OPTIONS, e.target.value);
                  if (source) {
                    changeSourceOrType(source, draft.type);
                  }
                }}
              >
                {SOURCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label={RECORD_FORM.type}>
            {(field) => (
              <Select
                id={field.id}
                aria-describedby={field.describedBy}
                value={draft.type}
                onChange={(e) => {
                  const type = oneOf(TAX_RECORD_TYPES, e.target.value);
                  if (type) {
                    changeSourceOrType(draft.source, type);
                  }
                }}
              >
                {TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </div>
        {linkable.length > 0 ? (
          <FormField
            label={RECORD_FORM.linkedAccount}
            hint={
              draft.source === "rental"
                ? RECORD_FORM.linkedRentalHint
                : RECORD_FORM.linkedSavingsHint
            }
          >
            {(field) => (
              <Select
                id={field.id}
                aria-describedby={field.describedBy}
                value={linkedAccountId}
                onChange={(e) => set("accountId", e.target.value || null)}
              >
                <option value="">{RECORD_FORM.notLinked}</option>
                {linkable.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name?.trim() || RECORD_FORM.unnamedAccount}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        ) : null}
        {receiptFirst ? null : receiptPart}
        {saveError ? (
          <p className={saveErrorText()} role="alert">
            {saveError}
          </p>
        ) : null}
        <CollapsibleDrawer
          title={RECORD_FORM.categoryAndNotes}
          variant="quiet"
          defaultOpen={hasDetails}
          openSignal={categoryToCheck}
        >
          <div className={moreDetails()}>
            <FormField
              label={RECORD_FORM.category}
              hint={categoryHint(draft.category)}
              error={errors.category}
            >
              {(field) => (
                <Select
                  id={field.id}
                  aria-describedby={field.describedBy}
                  value={draft.category}
                  onChange={(e) => set("category", e.target.value)}
                >
                  {draftUnlisted ? (
                    <option value={draft.category} disabled>
                      {RECORD_FORM.chooseCategory}
                    </option>
                  ) : null}
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {categoryShortLabel(c)}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField label={RECORD_FORM.notes}>
              {(field) => (
                <TextInput
                  {...controlProps(field)}
                  autoComplete="off"
                  value={draft.notes}
                  onChange={(e) => set("notes", e.target.value)}
                />
              )}
            </FormField>
          </div>
        </CollapsibleDrawer>
        {/* Scrolls with the form: three buttons in the bar below covered a quarter of a phone. */}
        {mode === "add" && onSaveAndAddAnother ? (
          <div className={anotherRow()}>
            <Button
              size="sm"
              type="button"
              variant="ghost"
              onClick={saveAndAddAnother}
              pending={busy}
            >
              Add and start another
            </Button>
          </div>
        ) : null}
        <FormActions>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {RECORD_FORM.cancel}
          </Button>
          <Button type="submit" variant="primary" pending={busy}>
            {mode === "edit" ? RECORD_FORM.save : RECORD_FORM.addType[draft.type]}
          </Button>
        </FormActions>
      </form>
    </Dialog>
  );
};
