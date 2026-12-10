import { formatWorkLogHours, invoicingMoneyFractionDigits } from "@flump/finance-engine/invoicing";
import type {
  InvoiceActionKind,
  InvoiceMetaPart,
  InvoicingPageInvoice,
  InvoicingPageSavedInvoice,
} from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { useMemo } from "react";
import { View } from "react-native";
import {
  dueOn,
  hoursText,
  INVOICE_CARD,
  INVOICE_STATUS_LABELS,
  invoiceHoursLabel,
  invoiceNotesText,
  invoiceTitle,
  invoiceVatLabel,
  issuedOn,
  META_SEPARATOR,
  paidOn,
  taxYearOf,
} from "../../copy/invoicing";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { formatPounds } from "../Money/Money";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./InvoiceCard.styles";

/** The invoice actions that write; offline hides them, as every write. */
const WRITE_ACTIONS: ReadonlySet<InvoiceActionKind> = new Set([
  "edit-draft",
  "issue",
  "mark-paid",
  "void",
  "delete-draft",
  "sync-to-tax",
]);

export interface InvoiceCardProps<I extends InvoicingPageInvoice = InvoicingPageInvoice> {
  /** One invoice from the engine's `selectInvoicingPage`: the invoice, meta parts, notes, actions. */
  card: InvoicingPageSavedInvoice<I>;
  /** Saved VAT number, shown beside the VAT rate as web does. */
  vatNumber: string | null;
  /** Offline hides every write. */
  offline?: boolean;
  /** Another write is in flight: write buttons wait. */
  busy?: boolean;
  onEditDraft: (invoice: I) => void;
  onIssue: (invoice: I) => void;
  onMarkPaid: (invoice: I) => void;
  onVoid: (invoice: I) => void;
  onDeleteDraft: (invoice: I) => void;
  onSyncToTax: (invoice: I) => void;
  onViewSelfAssessment: () => void;
  /** "Share as PDF" (S23 follow-ups ruling 3): makes the invoice's PDF and opens the share sheet. */
  onSharePdf: (invoice: I) => void;
  /** The PDF of this invoice: being made (the button is busy), or it could not be (a line shows). */
  pdf?: "idle" | "busy" | "failed";
  /** Defaults to `invoice-card-<id>`. */
  testID?: string;
}

const money = (value: number) => formatPounds(value, invoicingMoneyFractionDigits(value));
const displayDate = (iso: string) => formatDate(iso, { placeholder: iso });

function metaPartText(part: InvoiceMetaPart): string {
  switch (part.kind) {
    case "issued":
      return issuedOn(displayDate(part.date));
    case "due":
      return dueOn(displayDate(part.date));
    case "tax-year":
      return taxYearOf(part.taxYear);
    case "paid":
      return paidOn(displayDate(part.date));
  }
}

/**
 * One invoice (E12 S23 PR C), as web's invoice card: "INV-0001: Client", the meta line (dates
 * through `formatDate`), the status, hours and items, subtotal, VAT and total as stored, the notes,
 * then the actions the engine's `invoiceCardActions` gives the status. A void invoice shows its
 * stored figures with 0 items (voiding unlinks the entries). No red and no warning on an unpaid
 * invoice. "Share as PDF" makes the invoice's PDF on the phone and opens the share sheet (S23
 * follow-ups ruling 3); it needs no connection, so it shows offline too.
 */
export function InvoiceCard<I extends InvoicingPageInvoice = InvoicingPageInvoice>({
  card,
  vatNumber,
  offline = false,
  busy = false,
  onEditDraft,
  onIssue,
  onMarkPaid,
  onVoid,
  onDeleteDraft,
  onSyncToTax,
  onViewSelfAssessment,
  onSharePdf,
  pdf = "idle",
  testID,
}: InvoiceCardProps<I>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { invoice, metaParts, notes, actions, showVat } = card;
  const id = testID ?? `invoice-card-${invoice.id}`;
  const number = invoice.invoiceNumber;
  const visible = actions.actions.filter((kind) => !(offline && WRITE_ACTIONS.has(kind)));

  const renderAction = (kind: InvoiceActionKind) => {
    switch (kind) {
      case "edit-draft":
        return (
          <Button
            key={kind}
            label={INVOICE_CARD.editDraft}
            accessibilityLabel={`${INVOICE_CARD.editDraft} ${number}`}
            variant="secondary"
            size="sm"
            disabled={busy}
            testID={`${id}-edit`}
            onPress={() => onEditDraft(invoice)}
          />
        );
      case "issue":
        return (
          <Button
            key={kind}
            label={INVOICE_CARD.issue}
            accessibilityLabel={`${INVOICE_CARD.issue} ${number}`}
            size="sm"
            disabled={busy}
            testID={`${id}-issue`}
            onPress={() => onIssue(invoice)}
          />
        );
      case "mark-paid":
        return (
          <Button
            key={kind}
            label={INVOICE_CARD.markPaid}
            accessibilityLabel={`${INVOICE_CARD.markPaid} ${number}`}
            size="sm"
            disabled={busy}
            testID={`${id}-mark-paid`}
            onPress={() => onMarkPaid(invoice)}
          />
        );
      case "void":
        return (
          <Button
            key={kind}
            label={INVOICE_CARD.void}
            accessibilityLabel={`${INVOICE_CARD.void} ${number}`}
            variant="secondary"
            size="sm"
            disabled={busy}
            testID={`${id}-void`}
            onPress={() => onVoid(invoice)}
          />
        );
      case "delete-draft":
        return (
          <Button
            key={kind}
            label={INVOICE_CARD.deleteDraft}
            accessibilityLabel={`${INVOICE_CARD.deleteDraft} ${number}`}
            variant="secondary"
            size="sm"
            disabled={busy}
            testID={`${id}-delete`}
            onPress={() => onDeleteDraft(invoice)}
          />
        );
      case "sync-to-tax":
        return (
          <View key={kind} style={styles.sync}>
            <Button
              label={INVOICE_CARD.syncToTax}
              accessibilityLabel={`${INVOICE_CARD.syncToTax} ${number}`}
              size="sm"
              disabled={busy}
              testID={`${id}-sync`}
              onPress={() => onSyncToTax(invoice)}
            />
            <Text textStyle="body.sm" color="secondary" testID={`${id}-sync-helper`}>
              {INVOICE_CARD.syncHelper}
            </Text>
          </View>
        );
      case "view-self-assessment":
        return (
          <View key={kind} style={styles.sync}>
            <StatusBadge label={INVOICE_CARD.synced} tone="info" testID={`${id}-synced`} />
            <Button
              label={INVOICE_CARD.viewSelfAssessment}
              variant="secondary"
              size="sm"
              testID={`${id}-view-self-assessment`}
              onPress={onViewSelfAssessment}
            />
          </View>
        );
      case "print":
        return (
          <Button
            key={kind}
            label={INVOICE_CARD.sharePdf}
            accessibilityLabel={`${INVOICE_CARD.sharePdf} ${number}`}
            variant="secondary"
            size="sm"
            pending={pdf === "busy"}
            testID={`${id}-share-pdf`}
            onPress={() => onSharePdf(invoice)}
          />
        );
    }
  };

  return (
    <Card variant="glass" testID={id}>
      <View style={styles.base}>
        <View style={styles.headerRow}>
          <Text textStyle="label.md" wholeWords style={styles.title} testID={`${id}-title`}>
            {invoiceTitle(number, invoice.clientName)}
          </Text>
          <StatusBadge
            label={INVOICE_STATUS_LABELS[invoice.status]}
            tone={invoice.status === "paid" || invoice.status === "issued" ? "info" : "neutral"}
            testID={`${id}-status`}
          />
        </View>
        <Text textStyle="body.sm" color="secondary" tabular testID={`${id}-meta`}>
          {metaParts.map(metaPartText).join(META_SEPARATOR)}
        </Text>

        <View style={styles.totals}>
          <TotalRow
            label={invoiceHoursLabel(invoice.lineCount)}
            value={hoursText(formatWorkLogHours(invoice.totalHours))}
            styles={styles}
            testID={`${id}-hours`}
          />
          <TotalRow
            label={INVOICE_CARD.subtotal}
            value={money(invoice.subtotal)}
            styles={styles}
            testID={`${id}-subtotal`}
          />
          {showVat ? (
            <>
              <TotalRow
                label={invoiceVatLabel(invoice.vatRatePct ?? null, vatNumber)}
                value={money(invoice.vatAmount)}
                styles={styles}
                testID={`${id}-vat`}
              />
              <TotalRow
                label={INVOICE_CARD.totalWithVat}
                value={money(invoice.total)}
                styles={styles}
                testID={`${id}-total`}
              />
            </>
          ) : (
            <TotalRow
              label={INVOICE_CARD.total}
              value={money(invoice.total)}
              styles={styles}
              testID={`${id}-total`}
            />
          )}
        </View>

        <Text textStyle="body.sm" color="secondary" testID={`${id}-notes`}>
          {notes.hasNotes ? invoiceNotesText(notes.text) : INVOICE_CARD.noNotes}
        </Text>

        {visible.length > 0 ? (
          <View style={styles.actions}>{visible.map(renderAction)}</View>
        ) : null}
        {pdf === "failed" ? (
          <InlineAlert message={INVOICE_CARD.sharePdfFailed} testID={`${id}-share-pdf-error`} />
        ) : null}
      </View>
    </Card>
  );
}

function TotalRow({
  label,
  value,
  styles,
  testID,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
  testID: string;
}) {
  return (
    <View style={styles.totalRow} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text textStyle="body.sm" color="secondary" wholeWords>
        {label}
      </Text>
      <Text textStyle="label.md" tabular style={styles.figure} testID={testID}>
        {value}
      </Text>
    </View>
  );
}
