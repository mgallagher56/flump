import type {
  BusinessCostDto,
  BusinessPaymentDto,
  SaveBusinessPaymentRequest,
} from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  BUSINESS_COST_FORM as COST_COPY,
  BUSINESS_PAID_BY,
  BUSINESS_PAYMENT_FORM as COPY,
  businessPayers,
  OWNER_PAID,
} from "@flump/copy/business";
import type { BusinessFaces } from "@flump/copy/businessPeople";
import { SPLIT_COST_FORM as PRICE } from "@flump/copy/splitCosts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import type { ReceiptChange } from "../../data/receiptFiles";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyFields } from "../CurrencyFields/CurrencyFields";
import { usePrice } from "../CurrencyFields/usePrice";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { ReceiptField } from "../ReceiptField/ReceiptField";
import { useReceiptDraft } from "../ReceiptField/useReceiptDraft";
import type { ReceiptDraftOptions } from "../ReceiptField/useReceiptDraft";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./BusinessPaymentForm.styles";

export interface BusinessPaymentFormProps extends Omit<ReceiptDraftOptions, "savedReceipt"> {
  /** The payment to change, or null for a new one. */
  payment: BusinessPaymentDto | null;
  /** The costs a payment can be for. */
  costs: ReadonlyArray<BusinessCostDto>;
  faces: BusinessFaces;
  currency: string;
  /** "YYYY-MM-DD": a new payment starts on it. */
  today: string;
  /** The connection dropped with the form open: it stays, and saves once Flump answers. */
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onSave: (payment: SaveBusinessPaymentRequest, receipt: ReceiptChange) => void;
  onDelete: () => void;
  /** Opens the stored receipt. */
  onViewReceipt?: () => void;
  /** Something is missing: the parent brings the line that says so into view. */
  onInvalid?: () => void;
  onCancel: () => void;
  /** Defaults to "business-payment-form". */
  testID?: string;
}

const NO_COST = "none";
const BUSINESS = "business";
const PAID_BY = (["business", "owner"] as const).map((value) => ({
  value,
  label: BUSINESS_PAID_BY[value],
}));

const dateFrom = (date: string | null | undefined) => ({ iso: date || null, blank: !date });

/** Adds or changes a payment in a native sheet, as web's dialog. Its cost fills in most of it. */
export function BusinessPaymentForm({
  payment,
  costs,
  faces,
  currency,
  today,
  offline = false,
  saving = false,
  error = null,
  pickReceipt,
  discardReceipt,
  onSave,
  onDelete,
  onViewReceipt,
  onInvalid,
  onCancel,
  testID = "business-payment-form",
}: BusinessPaymentFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [costId, setCostId] = useState(payment?.costId ?? null);
  // The cost that last filled in the form, which can be another than the one now chosen.
  const [filledFrom, setFilledFrom] = useState<BusinessCostDto | null>(null);
  const [name, setName] = useState(payment?.name ?? "");
  const [paidTo, setPaidTo] = useState(payment?.paidTo ?? "");
  const [firstPaidOn] = useState(payment?.paidOn ?? today);
  // `iso` is null while the boxes do not make a real date.
  const [paidOn, setPaidOn] = useState(dateFrom(firstPaidOn));
  const [paidBy, setPaidBy] = useState(payment?.paidBy ?? "business");
  const [payer, setPayer] = useState(
    (payment?.paidBy === "owner" ? payment.paidByMemberId : faces.memberId) ?? OWNER_PAID,
  );
  const [repaidOn, setRepaidOn] = useState(dateFrom(payment?.repaidOn));
  const [share, setShare] = useState<number | null>(payment?.sharePercent ?? null);
  const [notes, setNotes] = useState(payment?.notes ?? "");
  const [tried, setTried] = useState(false);
  const price = usePrice({ ownCurrency: currency, saved: payment });
  const receipt = useReceiptDraft({
    savedReceipt: payment?.receiptFilename
      ? { name: payment.receiptFilename, mimeType: payment.receiptMimeType }
      : null,
    pickReceipt,
    discardReceipt,
  });

  // Gone when it was deleted somewhere else: the payment is then for none of them.
  const cost = costs.find((c) => c.id === costId);
  const owners = paidBy === "owner";
  const shared = faces.people.length > 0;
  const payers = businessPayers(faces, payment?.paidByMemberId);
  const reader = faces.memberId ?? OWNER_PAID;
  const payerId = payers.some(({ value }) => value === payer) ? payer : reader;
  const pickPaidBy = (next: "business" | "owner") => {
    setPaidBy(next);
    // The boxes come back empty after half a date, so nothing is then wrong with it.
    setRepaidOn((date) => dateFrom(date.iso));
  };
  const nameLine = name.trim() ? undefined : COPY.nameMissing;
  const paidOnLine = paidOn.iso ? undefined : COPY.paidOnMissing;
  const repaidLine = !owners || repaidOn.blank || repaidOn.iso ? undefined : COST_COPY.dateWrong;
  const shareLine =
    share === null || (Number.isInteger(share) && share >= 1 && share <= 99)
      ? undefined
      : COST_COPY.shareWrong;
  const ready = !nameLine && !paidOnLine && !repaidLine && !shareLine && price.ready;
  const shown = (line: string | undefined) => (tried ? line : undefined);

  /** Fills in what the cost says, over anything still empty or filled in from the cost before. */
  const pickCost = (id: string) => {
    const next = costs.find((c) => c.id === id);
    setCostId(next?.id ?? null);
    if (!next || payment) {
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

  const submit = () => {
    // Save waits while an image is made smaller.
    if (saving || offline || receipt.preparing) {
      return;
    }
    setTried(true);
    if (!ready || price.amount === null || paidOn.iso === null) {
      onInvalid?.();
      return;
    }
    onSave(
      {
        costId: cost?.id ?? null,
        name: name.trim(),
        paidTo: paidTo.trim() || null,
        amount: price.amount,
        original: price.original,
        paidOn: paidOn.iso,
        paidBy,
        ...(owners &&
          shared &&
          (payment || payerId !== reader) && {
            paidByMemberId: payerId === OWNER_PAID ? null : payerId,
          }),
        sharePercent: share,
        repaidOn: owners ? repaidOn.iso : null,
        notes: notes.trim() || null,
      },
      receipt.change,
    );
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {payment ? COPY.editTitle : COPY.addTitle}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && !ready ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      {costs.length > 0 ? (
        <FormField label={COPY.cost}>
          <SelectField
            label={COPY.cost}
            options={[
              { value: NO_COST, label: COPY.noCost },
              ...costs.map((c) => ({ value: c.id, label: c.name })),
            ]}
            value={cost?.id ?? NO_COST}
            onChange={pickCost}
            testID={`${testID}-cost`}
          />
        </FormField>
      ) : null}
      <FormField label={COPY.name} error={shown(nameLine)}>
        <TextField
          value={name}
          onChangeText={setName}
          accessibilityLabel={COPY.name}
          autoComplete="off"
          maxLength={120}
          testID={`${testID}-name`}
        />
      </FormField>
      <FormField label={PRICE.amount} error={shown(price.lines.asked)}>
        <CurrencyInput
          value={price.asked}
          onValueChange={price.setAsked}
          currency={price.currency}
          accessibilityLabel={PRICE.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      <CurrencyFields
        price={price}
        shown={shown}
        chargedHint={COST_COPY.chargedHint}
        testID={testID}
      />
      <FormField label={COPY.paidOn} error={shown(paidOnLine)}>
        <DateField
          label={COPY.paidOn}
          value={firstPaidOn}
          onValueChange={setPaidOn}
          testID={`${testID}-date`}
        />
      </FormField>
      <FormField label={COST_COPY.paidTo}>
        <TextField
          value={paidTo}
          onChangeText={setPaidTo}
          accessibilityLabel={COST_COPY.paidTo}
          autoComplete="off"
          maxLength={120}
          testID={`${testID}-paid-to`}
        />
      </FormField>
      {shared ? (
        <FormField label={COPY.paidBy}>
          <SelectField
            label={COPY.paidBy}
            options={[{ value: BUSINESS, label: BUSINESS_PAID_BY.business }, ...payers]}
            value={owners ? payerId : BUSINESS}
            onChange={(next) => {
              if (next !== BUSINESS) {
                setPayer(next);
              }
              pickPaidBy(next === BUSINESS ? "business" : "owner");
            }}
            testID={`${testID}-who-paid`}
          />
        </FormField>
      ) : (
        <OptionList
          label={COPY.paidBy}
          options={PAID_BY}
          value={paidBy}
          onChange={pickPaidBy}
          variant="segmented"
          testID={`${testID}-paid-by`}
        />
      )}
      {owners ? (
        <FormField label={COPY.repaidOn} hint={COPY.repaidHint} error={shown(repaidLine)}>
          <DateField
            label={COPY.repaidOn}
            value={repaidOn.iso ?? ""}
            onValueChange={setRepaidOn}
            clearable
            testID={`${testID}-repaid`}
          />
        </FormField>
      ) : null}
      <ReceiptField
        draft={receipt}
        title={COPY.receipt}
        saving={saving}
        offline={offline}
        onView={onViewReceipt}
        testID={`${testID}-receipt`}
      />
      <FormField label={COST_COPY.share} hint={COST_COPY.shareHint} error={shown(shareLine)}>
        <PercentInput
          value={share}
          onValueChange={setShare}
          accessibilityLabel={COST_COPY.share}
          testID={`${testID}-share`}
        />
      </FormField>
      <FormField label={COST_COPY.notes}>
        <TextField
          value={notes}
          onChangeText={setNotes}
          accessibilityLabel={COST_COPY.notes}
          autoComplete="off"
          maxLength={2000}
          testID={`${testID}-notes`}
        />
      </FormField>
      <View style={styles.actions}>
        <Button
          label={COST_COPY.save}
          pending={saving}
          disabled={offline || receipt.preparing}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        {payment ? (
          <Button
            label={COPY.delete}
            variant="dangerSubtle"
            disabled={saving || offline}
            testID={`${testID}-delete`}
            onPress={onDelete}
          />
        ) : null}
        <Button
          label={COST_COPY.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
