import type {
  BusinessCostDto,
  BusinessPaymentDto,
  SaveBusinessPaymentRequest,
} from "@flump/api-contract";
import {
  BUSINESS_COST_FORM as COST_COPY,
  BUSINESS_PAID_BY,
  BUSINESS_PAYMENT_FORM as COPY,
  businessPayers,
  OWNER_PAID,
} from "@flump/copy/business";
import type { BusinessFaces } from "@flump/copy/businessPeople";
import {
  Button,
  controlProps,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  PercentInput,
  SegmentedControl,
  Select,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { ChangeEvent, FC, FormEvent } from "react";
import { PriceFields } from "~/components/dialogs/PriceFields/PriceFields";
import { fieldPair } from "~/components/dialogs/PriceFields/PriceFields.styles";
import { usePrice } from "~/components/dialogs/PriceFields/usePrice";
import { ReceiptField } from "~/components/receipts/ReceiptField/ReceiptField";
import { useReceiptFocus } from "~/components/receipts/ReceiptField/useReceiptFocus";
import { prepareReceiptFile } from "~/containers/tax/receipt-file";
import { useFormCheck } from "~/hooks/useFormCheck";
import type { SaveState } from "~/hooks/useIntentSave";
import { isFullDate, isShare } from "../../business";
import type { ReceiptChange } from "../../business";
import { paymentForm } from "./BusinessPaymentDialog.styles";

export interface BusinessPaymentDialogProps {
  open: boolean;
  /** The payment to edit, or "new" to add one. */
  payment: BusinessPaymentDto | "new";
  /** The costs a payment can be for. */
  costs: ReadonlyArray<BusinessCostDto>;
  /** A new key starts the form again. */
  formKey: string;
  faces: BusinessFaces;
  currency: string;
  today: string;
  state: SaveState;
  onCancel: () => void;
  onSave: (payment: SaveBusinessPaymentRequest, receipt: ReceiptChange) => void;
  onDelete: () => void;
}

/** Adds or changes a payment. Choosing its cost fills in most of it. */
export const BusinessPaymentDialog: FC<BusinessPaymentDialogProps> = ({
  open,
  payment,
  formKey,
  onCancel,
  ...form
}) => (
  <Dialog
    id="business-payment"
    open={open}
    title={payment === "new" ? COPY.addTitle : COPY.editTitle}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    <PaymentForm {...form} key={formKey} payment={payment} onCancel={onCancel} />
  </Dialog>
);

const PAID_BY = ["business", "owner"] as const;
const BUSINESS = "business";

const RECEIPT_ID = "business-receipt";

const PaymentForm: FC<Omit<BusinessPaymentDialogProps, "open" | "formKey">> = ({
  payment,
  costs,
  faces,
  currency,
  today,
  state,
  onCancel,
  onSave,
  onDelete,
}) => {
  const saved = payment === "new" ? null : payment;
  const [costId, setCostId] = useState(saved?.costId ?? "");
  // The cost that last filled in the form, which can be another than the one now chosen.
  const [filledFrom, setFilledFrom] = useState<BusinessCostDto | null>(null);
  const [name, setName] = useState(saved?.name ?? "");
  const [paidTo, setPaidTo] = useState(saved?.paidTo ?? "");
  const [paidOn, setPaidOn] = useState(saved?.paidOn ?? today);
  const [paidBy, setPaidBy] = useState(saved?.paidBy ?? "business");
  const [payer, setPayer] = useState(
    (saved?.paidBy === "owner" ? saved.paidByMemberId : faces.memberId) ?? OWNER_PAID,
  );
  const [repaidOn, setRepaidOn] = useState(saved?.repaidOn ?? "");
  const [share, setShare] = useState<number | null>(saved?.sharePercent ?? null);
  const [notes, setNotes] = useState(saved?.notes ?? "");
  const price = usePrice({ ownCurrency: currency, saved });
  const [receipt, setReceipt] = useState<ReceiptChange>(null);
  const [receiptError, setReceiptError] = useState<string | undefined>(undefined);
  const [preparing, setPreparing] = useState(false);
  const { formRef, check, shown } = useFormCheck();

  const newFile = receipt instanceof File ? receipt : null;
  const savedReceipt = receipt === null && saved?.receiptFilename ? saved : null;
  const filename = newFile?.name ?? savedReceipt?.receiptFilename ?? null;
  const focusReceipt = useReceiptFocus(RECEIPT_ID, filename);

  // Gone when it was deleted on another device: the payment is then for none of them.
  const cost = costs.find((c) => c.id === costId);
  const nameLine = name.trim() ? undefined : COPY.nameMissing;
  const paidOnLine = isFullDate(paidOn) ? undefined : COPY.paidOnMissing;
  const repaidLine = repaidOn === "" || isFullDate(repaidOn) ? undefined : COST_COPY.dateWrong;
  const shareLine = isShare(share) ? undefined : COST_COPY.shareWrong;
  const owners = paidBy === "owner";
  const shared = faces.people.length > 0;
  const payers = businessPayers(faces, saved?.paidByMemberId);
  const reader = faces.memberId ?? OWNER_PAID;
  const payerId = payers.some(({ value }) => value === payer) ? payer : reader;

  /** Fills in what the cost says, over anything still empty or filled in from the cost before. */
  const pickCost = (id: string) => {
    setCostId(id);
    const next = costs.find((c) => c.id === id);
    if (!next || saved) {
      return;
    }
    setFilledFrom(next);
    if (name.trim() === "" || name === filledFrom?.name) {
      setName(next.name);
    }
    if (paidTo.trim() === "" || paidTo === filledFrom?.paidTo) {
      setPaidTo(next.paidTo ?? "");
    }
    if (share === null || share === filledFrom?.sharePercent) {
      setShare(next.sharePercent);
    }
    if (
      price.asked === null ||
      price.asked === (filledFrom?.original?.amount ?? filledFrom?.amount)
    ) {
      price.fill(next);
    }
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    setReceiptError(undefined);
    setPreparing(true);
    const prepared = await prepareReceiptFile(file);
    setPreparing(false);
    if (prepared.kind === "refused") {
      setReceiptError(prepared.error);
      input.value = "";
      return;
    }
    focusReceipt("remove");
    setReceipt(prepared.file);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    const wrong = nameLine ?? paidOnLine ?? shareLine ?? (owners ? repaidLine : undefined);
    if (state.saving || preparing || wrong || !price.ready || price.amount === null) {
      return;
    }
    onSave(
      {
        costId: cost?.id ?? null,
        name: name.trim(),
        paidTo: paidTo.trim() || null,
        amount: price.amount,
        original: price.original,
        paidOn,
        paidBy,
        ...(owners &&
          shared &&
          (saved || payerId !== reader) && {
            paidByMemberId: payerId === OWNER_PAID ? null : payerId,
          }),
        sharePercent: share,
        repaidOn: owners && repaidOn ? repaidOn : null,
        notes: notes.trim() || null,
      },
      receipt,
    );
  };

  return (
    <form noValidate ref={formRef} className={paymentForm()} onSubmit={submit}>
      {costs.length > 0 ? (
        <FormField id="business-payment-cost" label={COPY.cost}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={[
                { value: "", label: COPY.noCost },
                ...costs.map((c) => ({ value: c.id, label: c.name })),
              ]}
              value={cost?.id ?? ""}
              onChange={(e) => pickCost(e.target.value)}
            />
          )}
        </FormField>
      ) : null}
      <FormField required error={shown(nameLine)} id="business-payment-name" label={COPY.name}>
        {(field) => (
          <TextInput
            {...controlProps(field)}
            autoComplete="off"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </FormField>
      <PriceFields
        chargedHint={COST_COPY.chargedHint}
        idPrefix="business-payment"
        price={price}
        shown={shown}
      />
      <div className={fieldPair()}>
        <FormField
          required
          error={shown(paidOnLine)}
          id="business-payment-date"
          label={COPY.paidOn}
        >
          {(field) => (
            <TextInput
              {...controlProps(field)}
              type="date"
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
            />
          )}
        </FormField>
        <FormField id="business-payment-paid-to" label={COST_COPY.paidTo}>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              autoComplete="off"
              maxLength={120}
              value={paidTo}
              onChange={(e) => setPaidTo(e.target.value)}
            />
          )}
        </FormField>
      </div>
      {shared ? (
        <FormField id="business-payment-paid-by" label={COPY.paidBy}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={[{ value: BUSINESS, label: BUSINESS_PAID_BY.business }, ...payers]}
              value={owners ? payerId : BUSINESS}
              onChange={(e) => {
                const { value } = e.target;
                setPaidBy(value === BUSINESS ? "business" : "owner");
                if (value !== BUSINESS) {
                  setPayer(value);
                }
              }}
            />
          )}
        </FormField>
      ) : (
        <SegmentedControl
          legend={COPY.paidBy}
          options={PAID_BY.map((value) => ({ value, label: BUSINESS_PAID_BY[value] }))}
          value={paidBy}
          onValueChange={setPaidBy}
        />
      )}
      {owners ? (
        <FormField
          error={shown(repaidLine)}
          hint={COPY.repaidHint}
          id="business-payment-repaid"
          label={COPY.repaidOn}
        >
          {(field) => (
            <TextInput
              {...controlProps(field)}
              type="date"
              value={repaidOn}
              onChange={(e) => setRepaidOn(e.target.value)}
            />
          )}
        </FormField>
      ) : null}
      <ReceiptField
        action={
          savedReceipt ? (
            <Button asChild size="sm" variant="outline">
              <a
                aria-label={`${COPY.viewReceipt} ${savedReceipt.receiptFilename}`}
                href={`/app/business/receipts/${encodeURIComponent(savedReceipt.id)}`}
                rel="noopener noreferrer"
                target="_blank"
              >
                {COPY.viewReceipt}
              </a>
            </Button>
          ) : undefined
        }
        busy={preparing || state.saving}
        error={receiptError}
        filename={filename}
        idPrefix={RECEIPT_ID}
        label={COPY.receipt}
        mimeType={newFile?.type ?? savedReceipt?.receiptMimeType ?? null}
        preparing={preparing}
        onFile={(e) => void onFile(e)}
        onRemove={() => {
          focusReceipt("upload");
          setReceipt(saved?.receiptFilename ? "remove" : null);
        }}
      />
      <div className={fieldPair()}>
        <FormField
          error={shown(shareLine)}
          hint={COST_COPY.shareHint}
          id="business-payment-share"
          label={COST_COPY.share}
        >
          {(field) => (
            <PercentInput {...controlProps(field)} value={share} onValueChange={setShare} />
          )}
        </FormField>
        <FormField id="business-payment-notes" label={COST_COPY.notes}>
          {(field) => (
            <TextInput
              {...controlProps(field)}
              autoComplete="off"
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          )}
        </FormField>
      </div>
      {state.error ? <InlineAlert tone="danger">{state.error}</InlineAlert> : null}
      <FormActions
        leading={
          saved ? (
            <Button disabled={state.saving} type="button" variant="dangerSubtle" onClick={onDelete}>
              {COPY.delete}
            </Button>
          ) : undefined
        }
      >
        <Button disabled={state.saving} type="button" variant="ghost" onClick={onCancel}>
          {COST_COPY.cancel}
        </Button>
        <Button
          disabled={preparing}
          id="business-payment-save"
          pending={state.saving}
          type="submit"
        >
          {COST_COPY.save}
        </Button>
      </FormActions>
    </form>
  );
};
