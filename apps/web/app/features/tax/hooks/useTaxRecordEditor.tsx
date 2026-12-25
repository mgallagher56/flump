import { recordFromCalculatedFigure } from "@flump/copy/calculatedFigures";
import { PENSION_PAYMENT_FORM } from "@flump/copy/pensionPayments";
import { deleteTitle, RECORD_FORM, TAX_FORM_NOT_OPENED } from "@flump/copy/selfAssessment";
import {
  isPersonalPensionRecord,
  PERSONAL_PENSION_CATEGORY,
  rememberedAddKey,
} from "@flump/finance-engine";
import type {
  AddKey,
  CalculatedInterestOffer,
  TaxAccount,
  TaxRecord,
  TaxSource,
} from "@flump/finance-engine";
import { ConfirmDialog, useOptionalToast } from "@repo/ui";
import { useRef, useState } from "react";
import type { ReactElement } from "react";
import { useFetcher } from "react-router";
import { useFetcherOutcome } from "~/features/feedback/hooks/useFetcherOutcome";
import { plusPromptOf } from "~/features/plus/plusPrompt";
import { useLateComponent } from "~/hooks/useLateComponent";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { versionField } from "~/services/conflict";
import { isNotSaved, isSavedEarlier } from "~/services/not-saved";
import { newRequestId } from "~/utils/newRequestId";
import { TaxReceiptDialog } from "../components/TaxReceiptDialog/TaxReceiptDialog";
import type { TaxRecordDraft } from "../components/TaxRecordDialog/TaxRecordDialog";
import { driveReceiptsFor, isDriveFileId } from "../driveReceipts";
import type { DriveReceiptsConfig } from "../driveReceipts";
import { isReceiptReadingOn, receiptReadingClient } from "../receiptReading";
import { selectableCategories } from "../selectableCategories";
import { recordAmount } from "../tax-labels";
import { pensionPaymentDialogFile, taxRecordDialogFile } from "../taxFormFiles";

const emptyTaxRecordDraft = (
  source: TaxSource,
  type: "income" | "expense",
  date: string,
): TaxRecordDraft => ({
  name: "",
  source,
  type,
  // A new PAYE record starts on a bonus: salary comes from the saved profile only.
  category: selectableCategories(source, type)[0]?.id ?? "",
  amount: null,
  date,
  frequency: "monthly",
  endDate: "",
  notes: "",
  receiptFilename: null,
  receiptMimeType: null,
  receiptFile: null,
  receiptCleared: false,
  receiptDriveFileId: null,
  accountId: null,
});

const draftFromTaxRecord = (record: TaxRecord): TaxRecordDraft => ({
  name: record.name,
  source: record.source,
  type: record.type,
  category: record.category,
  amount: recordAmount(record),
  date: record.date,
  frequency: record.frequency,
  endDate: record.endDate || "",
  notes: record.notes || "",
  receiptFilename: record.receiptFilename,
  receiptMimeType: record.receiptMimeType,
  receiptFile: null,
  receiptCleared: false,
  receiptDriveFileId: null,
  accountId: record.accountId ?? null,
});

/** The action's `receiptError`: the record saved, its receipt did not. */
const receiptErrorOf = (result: unknown): string | null => {
  if (typeof result !== "object" || result === null || !("receiptError" in result)) {
    return null;
  }
  return typeof result.receiptError === "string" && result.receiptError
    ? result.receiptError
    : null;
};

/** The first day of a tax year ("2026/27" is 6 April 2026), where new records start. */
const firstDayOf = (taxYear: string): string =>
  `${taxYear.split("/")[0] || new Date().getFullYear().toString()}-04-06`;

/** The record a confirmed "Calculated" figure becomes (owner decision 5). */
const draftFromCalculatedOffer = (
  offer: CalculatedInterestOffer,
  taxYear: string,
): TaxRecordDraft => {
  const record = recordFromCalculatedFigure(offer, taxYear);
  return { ...emptyTaxRecordDraft(record.source, record.type, record.date), ...record };
};

const recordAddKey = rememberedAddKey();

const figureAddKeys = new Map<string, AddKey>();

const figureAddKey = (offer: CalculatedInterestOffer, taxYear: string): AddKey => {
  const figure = [offer.accountId, offer.kind, taxYear].join(" ");
  const kept = figureAddKeys.get(figure) ?? rememberedAddKey();
  figureAddKeys.set(figure, kept);
  return kept;
};

interface AddTries {
  from: AddKey;
  key: string;
  sent: ReadonlyArray<Record<string, string>>;
  recordsWhenSent: ReadonlyArray<TaxRecord>;
}

export interface UseTaxRecordEditorOptions {
  /** The saved records, so an edit sends the latest saved version. */
  records: Array<TaxRecord>;
  /** The page's tax year: new records start on its first day. */
  taxYear: string;
  /** The user's accounts, for linking a rental or savings record to the account it describes. */
  accounts?: ReadonlyArray<TaxAccount>;
  /** The Google Drive Picker config from the page's loader; null when it is not set. */
  driveReceipts?: DriveReceiptsConfig | null;
}

/**
 * Adding, editing, deleting and viewing the receipt of one tax record, shared by the Self
 * Assessment page and each income source's page. It owns the page's fetcher, which posts to the
 * route the page is on, and returns the dialogs to render once at the foot of the page.
 */
export function useTaxRecordEditor({
  records,
  taxYear,
  accounts = [],
  driveReceipts = null,
}: UseTaxRecordEditorOptions) {
  const fetcher = useFetcher();
  // "Choose from Google Drive" only while its rollout flag is on and the config is set.
  const features = useRolloutFeatures();
  const drive = driveReceiptsFor(features, driveReceipts);
  const [isRecordDialogOpen, setIsRecordDialogOpen] = useState(false);
  const toast = useOptionalToast()?.toast;
  const {
    Late: TaxRecordDialog,
    open: openLate,
    isSlow: openingSlowly,
  } = useLateComponent(taxRecordDialogFile.fetched, taxRecordDialogFile.fetch);
  const {
    Late: PensionPaymentDialog,
    open: openLatePension,
    isSlow: pensionOpeningSlowly,
  } = useLateComponent(pensionPaymentDialogFile.fetched, pensionPaymentDialogFile.fetch);
  /** Opens the form for the draft: a pension payment has its own. */
  const openFormFor = (next: TaxRecordDraft) =>
    (isPersonalPensionRecord(next) ? openLatePension : openLate)(
      () => setIsRecordDialogOpen(true),
      () => toast?.({ ...TAX_FORM_NOT_OPENED, tone: "danger" }),
    );
  const [editingRecord, setEditingRecord] = useState<TaxRecord | null>(null);
  const [draft, setDraft] = useState<TaxRecordDraft>(() =>
    emptyTaxRecordDraft("self-employed", "income", firstDayOf(taxYear)),
  );
  const [recordToDelete, setRecordToDelete] = useState<TaxRecord | null>(null);
  const [receiptRecord, setReceiptRecord] = useState<TaxRecord | null>(null);
  // The record just added with "Add and start another" (E38 S2), said in the dialog.
  const [savedName, setSavedName] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  // The draft saved with "Add and start another", until its save lands.
  const another = useRef<TaxRecordDraft | null>(null);

  // The record saved but its receipt did not: said on the page, with the dialog closed.
  const [receiptNotice, setReceiptNotice] = useState<string | null>(null);
  // The record saved but its receipt was over the free plan's receipts this tax year (Flump Plus).
  const [receiptPlusPrompt, setReceiptPlusPrompt] = useState(false);

  const deleteOutcome = useFetcherOutcome(fetcher, { onSuccess: () => setRecordToDelete(null) });
  // A failed add or edit is said on the page, never dropped silently. The dialog closes only once
  // the save lands, so a failed save keeps what the user entered. After "Add and start another"
  // it stays open on a blank record with the same source, type, date and frequency. A save whose
  // record landed but whose receipt did not closes the dialog either way: the record exists now, so
  // saving the dialog again would add it twice (or send the version it had before this save).
  const saveOutcome = useFetcherOutcome(fetcher, {
    onSuccess: () => {
      const saved = another.current;
      another.current = null;
      if (plusPromptOf(fetcher.data) === "receipts") {
        setReceiptPlusPrompt(true);
        setIsRecordDialogOpen(false);
        return;
      }
      const receiptError = receiptErrorOf(fetcher.data);
      if (receiptError) {
        setReceiptNotice(receiptError);
        setIsRecordDialogOpen(false);
        return;
      }
      if (!saved) {
        setIsRecordDialogOpen(false);
        return;
      }
      setDraft({
        ...emptyTaxRecordDraft(saved.source, saved.type, saved.date),
        frequency: saved.frequency,
      });
      setSavedName(saved.name);
      setSavedCount((n) => n + 1);
    },
  });

  const addTries = useRef<AddTries | null>(null);
  const settleAdd = (answer: unknown) => {
    const sent = addTries.current;
    const names = typeof answer === "object" && answer !== null && "requestId" in answer;
    if (!sent || !names || answer.requestId !== sent.key) {
      return;
    }
    if (!isNotSaved(answer) || isSavedEarlier(answer)) {
      sent.from.used(sent.key);
      addTries.current = null;
    }
  };
  const addOutcome = useFetcherOutcome(fetcher, {
    onSuccess: () => settleAdd(fetcher.data),
    onFailure: settleAdd,
  });

  const openForm = (record: TaxRecord | null, next: TaxRecordDraft) => {
    setEditingRecord(record);
    setDraft(next);
    // A new dialog never opens with the alert from an earlier failed save.
    saveOutcome.dismiss();
    setSavedName(null);
    openFormFor(next);
  };

  const openNew = (next: TaxRecordDraft) => {
    if (addTries.current) {
      addTries.current = { ...addTries.current, sent: [] };
    }
    openForm(null, next);
  };

  const openAdd = (source: TaxSource, type: "income" | "expense") =>
    openNew(emptyTaxRecordDraft(source, type, firstDayOf(taxYear)));

  /** A payment into the person's own pension: a savings expense with its own form. */
  const openAddPensionPayment = () =>
    openNew({
      ...emptyTaxRecordDraft("savings", "expense", firstDayOf(taxYear)),
      category: PERSONAL_PENSION_CATEGORY,
      name: PENSION_PAYMENT_FORM.defaultName,
    });

  const openEdit = (record: TaxRecord) => openForm(record, draftFromTaxRecord(record));

  const requestDelete = (id: string) => setRecordToDelete(records.find((r) => r.id === id) ?? null);

  const addFields = (fields: Record<string, string>, from: AddKey, figure: boolean) => {
    const key = from.current(newRequestId);
    const last = addTries.current;
    const known =
      last?.key === key && (!figure || last.recordsWhenSent === records) ? last.sent : [];
    addTries.current = { from, key, sent: [...known, fields], recordsWhenSent: records };
    addOutcome.begin();
    return {
      ...fields,
      requestId: key,
      tries: JSON.stringify(known),
      ...(figure && { calculated: "1" }),
    };
  };

  const submit = (
    values: TaxRecordDraft,
    editing: TaxRecord | null,
    figureKey: AddKey | null = null,
  ) => {
    setReceiptNotice(null);
    setReceiptPlusPrompt(false);
    const payload = {
      intent: editing ? "update-transaction" : "create-transaction",
      id: editing?.id || "",
      // The saved record's version, so a change made elsewhere is not overwritten.
      ...versionField(records.find((r) => r.id === editing?.id) ?? editing),
      name: values.name,
      source: values.source,
      type: values.type,
      category: values.category,
      amount: values.amount === null ? "" : values.amount.toString(),
      date: values.date,
      frequency: values.frequency,
      endDate: values.endDate || undefined,
      notes: values.notes || undefined,
      // An omitted receipt keeps the stored one; clearing must be said explicitly.
      receiptClear: values.receiptCleared && !values.receiptFile ? "1" : undefined,
      // Empty clears the link; the action sends null.
      accountId: values.accountId ?? "",
    };
    // fetcher.submit turns an undefined value into the text "undefined", which the backend
    // rejects (an end date of "undefined"), so absent fields are left out of the form data.
    const typed = Object.fromEntries(
      Object.entries(payload).filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    const fields = editing
      ? typed
      : addFields(typed, figureKey ?? recordAddKey, figureKey !== null);
    saveOutcome.begin();
    if (!values.receiptFile) {
      void fetcher.submit(fields, { method: "POST" });
      return;
    }
    // A new receipt goes as a file part (the action sends its bytes on), so the form is multipart.
    const formData = new FormData();
    for (const [name, value] of Object.entries(fields)) {
      formData.append(name, value);
    }
    formData.append("receiptFile", values.receiptFile, values.receiptFile.name);
    // The Drive file the receipt was copied from, so the record can link back to it.
    if (isDriveFileId(values.receiptDriveFileId)) {
      formData.append("receiptDriveFileId", values.receiptDriveFileId);
    }
    void fetcher.submit(formData, { method: "POST", encType: "multipart/form-data" });
  };

  const save = (values: TaxRecordDraft) => {
    if (saveOutcome.pending) {
      return;
    }
    another.current = null;
    submit(values, editingRecord);
  };

  /** Adds this record and keeps the dialog open for the next one. */
  const saveAndAddAnother = (values: TaxRecordDraft) => {
    if (saveOutcome.pending) {
      return;
    }
    another.current = values;
    submit(values, null);
  };

  /** Adds a confirmed "Calculated" figure as a record, with no dialog (owner decision 5). */
  const addCalculated = (offer: CalculatedInterestOffer) => {
    another.current = null;
    setIsRecordDialogOpen(false);
    submit(draftFromCalculatedOffer(offer, taxYear), null, figureAddKey(offer, taxYear));
  };

  const confirmDelete = () => {
    if (!recordToDelete) {
      return;
    }
    deleteOutcome.begin();
    void fetcher.submit(
      { intent: "delete-transaction", id: recordToDelete.id },
      { method: "POST" },
    );
  };

  const onRecordDialogOpenChange = (open: boolean) => {
    setIsRecordDialogOpen(open);
    if (!open) {
      saveOutcome.dismiss();
      another.current = null;
    }
  };
  const isPensionPayment = isPersonalPensionRecord(draft);
  const saveBlocked = saveOutcome.status === "failed" && isSavedEarlier(fetcher.data);

  const dialogs: ReactElement = (
    <>
      {PensionPaymentDialog && isPensionPayment ? (
        <PensionPaymentDialog
          open={isRecordDialogOpen}
          onOpenChange={onRecordDialogOpenChange}
          mode={editingRecord ? "edit" : "add"}
          initial={draft}
          accounts={accounts}
          onSave={save}
          pending={saveOutcome.pending}
          saveError={saveOutcome.error}
          saveBlocked={saveBlocked}
        />
      ) : null}
      {TaxRecordDialog ? (
        <TaxRecordDialog
          open={isRecordDialogOpen && !isPensionPayment}
          onOpenChange={onRecordDialogOpenChange}
          mode={editingRecord ? "edit" : "add"}
          initial={draft}
          accounts={accounts}
          onSave={save}
          onSaveAndAddAnother={saveAndAddAnother}
          savedName={savedName}
          savedCount={savedCount}
          pending={saveOutcome.pending}
          saveError={saveOutcome.error}
          saveBlocked={saveBlocked}
          driveReceipts={drive}
          receiptReading={isReceiptReadingOn(features) ? receiptReadingClient : null}
        />
      ) : null}
      <TaxReceiptDialog record={receiptRecord} onClose={() => setReceiptRecord(null)} />
      <ConfirmDialog
        scope="single"
        open={recordToDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRecordToDelete(null);
            deleteOutcome.dismiss();
          }
        }}
        pending={deleteOutcome.pending}
        error={deleteOutcome.error}
        title={deleteTitle(recordToDelete?.name ?? "")}
        description={RECORD_FORM.deleteMessage}
        confirmLabel={RECORD_FORM.deleteRecord}
        tone="danger"
        onConfirm={confirmDelete}
      />
    </>
  );

  return {
    fetcher,
    saveOutcome,
    isRecordDialogOpen,
    openingSlowly: openingSlowly || pensionOpeningSlowly,
    openAdd,
    openAddPensionPayment,
    openEdit,
    requestDelete,
    viewReceipt: setReceiptRecord,
    addCalculated,
    /** Why a saved record's receipt did not save, for the page to show; null otherwise. */
    receiptNotice,
    dismissReceiptNotice: () => setReceiptNotice(null),
    /** True when a record saved without its receipt because of the free plan's limit. */
    receiptPlusPrompt,
    /** True while a save (an added "Calculated" figure included) is on its way. */
    saving: saveOutcome.pending,
    dialogs,
  };
}
