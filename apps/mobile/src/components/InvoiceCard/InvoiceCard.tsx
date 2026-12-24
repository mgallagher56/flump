import {
  dueOn,
  hoursText,
  INVOICE_CARD,
  INVOICE_STATUS_LABELS,
  invoiceHoursLabel,
  invoiceNotesText,
  invoiceTitle,
  invoiceVatLabel,
  issueDateOf,
  issuedOn,
  META_SEPARATOR,
  otherSelfEmployedIncomeLine,
  paidOn,
  restoreToDraftLabel,
  taxYearOf,
} from "@flump/copy/invoicing";
import {
  formatWorkLogHours,
  getUkTaxYearForDate,
  invoicingMoneyFractionDigits,
  voidedLinesMissing,
} from "@flump/finance-engine/invoicing";
import type {
  InvoiceActionKind,
  InvoiceMetaPart,
  InvoicingPageInvoice,
  InvoicingPageSavedInvoice,
} from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { useMemo } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";
import { factGridStyles } from "../../theme/factGrid";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { formatPounds } from "../Money/Money";
import { Pressable } from "../Pressable/Pressable";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./InvoiceCard.styles";

/** The invoice actions that go to Self Assessment. */
const SELF_ASSESSMENT_ACTIONS: ReadonlySet<InvoiceActionKind> = new Set([
  "sync-to-tax",
  "view-self-assessment",
]);

/** The invoice actions that write; offline hides them, as every write. */
const WRITE_ACTIONS: ReadonlySet<InvoiceActionKind> = new Set([
  "edit-draft",
  "issue",
  "mark-paid",
  "change-paid-date",
  "mark-unpaid",
  "void",
  "delete-draft",
  "restore-draft",
  "sync-to-tax",
]);

export interface InvoiceCardProps<I extends InvoicingPageInvoice = InvoicingPageInvoice> {
  /** One invoice from the engine's `selectInvoicingPage`: the invoice, meta parts, notes, actions. */
  card: InvoicingPageSavedInvoice<I>;
  /** Saved VAT number, shown beside the VAT rate as web does. */
  vatNumber: string | null;
  /** False outside the UK: no UK tax year. Defaults to the UK. */
  ukRules?: boolean;
  /** False while Self Assessment is closed to the person: no action adds to it or opens it. */
  selfAssessmentOn?: boolean;
  /**
   * Tax years where Self Assessment has self-employed income that no invoice added, for the line
   * beside "Add to Self Assessment"; undefined while loading, null when it could not be read.
   */
  otherIncomeTaxYears: ReadonlyArray<string> | null | undefined;
  /** Offline hides every write. */
  offline?: boolean;
  /** Another write is in flight: write buttons wait. */
  busy?: boolean;
  onEditDraft: (invoice: I) => void;
  onIssue: (invoice: I) => void;
  onMarkPaid: (invoice: I) => void;
  onChangePaidDate: (invoice: I) => void;
  onMarkUnpaid: (invoice: I) => void;
  onVoid: (invoice: I) => void;
  /** The undo icon beside an issued or void invoice's status: back to draft. */
  onRestoreDraft: (invoice: I) => void;
  onDeleteDraft: (invoice: I) => void;
  onSyncToTax: (invoice: I) => void;
  onViewSelfAssessment: () => void;
  onPreview: (invoice: I) => void;
  /** Defaults to `invoice-card-<id>`. */
  testID?: string;
}

const money = (value: number) => formatPounds(value, invoicingMoneyFractionDigits(value));
const displayDate = (iso: string) => formatDate(iso, { placeholder: iso });

function metaPartText(part: InvoiceMetaPart): string {
  switch (part.kind) {
    case "issue-date":
      return issueDateOf(displayDate(part.date));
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
 * then the actions the engine's `invoiceCardActions` gives the status. A void invoice shows the
 * hours it kept, or says its entries were not kept, and has no payment notes. No red and no warning
 * on an unpaid invoice. "Preview invoice" opens it as it will be sent (`InvoicePreview`); it needs no
 * connection, so it shows offline too.
 */
export function InvoiceCard<I extends InvoicingPageInvoice = InvoicingPageInvoice>({
  card,
  vatNumber,
  ukRules = true,
  selfAssessmentOn = true,
  otherIncomeTaxYears,
  offline = false,
  busy = false,
  onEditDraft,
  onIssue,
  onMarkPaid,
  onChangePaidDate,
  onMarkUnpaid,
  onVoid,
  onRestoreDraft,
  onDeleteDraft,
  onSyncToTax,
  onViewSelfAssessment,
  onPreview,
  testID,
}: InvoiceCardProps<I>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // On a wide page the totals sit four across, 12 apart, each label over its figure, as web's
  // `totalsGrid` from `sm`; anywhere else one line each, label then figure. Only the styles change.
  const { wide } = usePageLayout();
  const grid = useMemo(() => factGridStyles(theme, 4, "3", "3"), [theme]);
  const cell = wide ? grid.cell : undefined;
  const { invoice, metaParts, notes, actions, showVat } = card;
  const id = testID ?? `invoice-card-${invoice.id}`;
  const number = invoice.invoiceNumber;
  const visible = actions.actions.filter(
    (kind) =>
      !(offline && WRITE_ACTIONS.has(kind)) &&
      (selfAssessmentOn || !SELF_ASSESSMENT_ACTIONS.has(kind)),
  );

  const entriesNotKept = voidedLinesMissing(invoice);
  const otherIncomeLine =
    otherIncomeTaxYears !== undefined && invoice.paidDate && visible.includes("sync-to-tax")
      ? otherSelfEmployedIncomeLine(getUkTaxYearForDate(invoice.paidDate), otherIncomeTaxYears)
      : null;

  const renderAction = (kind: InvoiceActionKind) => {
    switch (kind) {
      case "edit-draft":
        return (
          <Button
            key={kind}
            label={INVOICE_CARD.editDraft}
            icon="pencil"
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
      case "change-paid-date":
        return (
          <Button
            key={kind}
            label={INVOICE_CARD.changePaidDate}
            accessibilityLabel={`${INVOICE_CARD.changePaidDate} ${number}`}
            variant="secondary"
            size="sm"
            disabled={busy}
            testID={`${id}-change-paid-date`}
            onPress={() => onChangePaidDate(invoice)}
          />
        );
      case "mark-unpaid":
        return (
          <Button
            key={kind}
            label={INVOICE_CARD.markUnpaid}
            accessibilityLabel={`${INVOICE_CARD.markUnpaid} ${number}`}
            variant="secondary"
            size="sm"
            disabled={busy}
            testID={`${id}-mark-unpaid`}
            onPress={() => onMarkUnpaid(invoice)}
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
      case "restore-draft":
        // Drawn beside the status, as web's icon button, not in the row of actions.
        return null;
      case "delete-draft":
        return (
          <Button
            key={kind}
            label={INVOICE_CARD.deleteDraft}
            accessibilityLabel={`${INVOICE_CARD.deleteDraft} ${number}`}
            variant="dangerSubtle"
            size="sm"
            disabled={busy}
            testID={`${id}-delete`}
            onPress={() => onDeleteDraft(invoice)}
          />
        );
      case "sync-to-tax":
        return (
          <View key={kind} style={styles.sync}>
            {otherIncomeLine ? (
              <Text textStyle="body.sm" tabular testID={`${id}-sync-warning`}>
                {otherIncomeLine}
              </Text>
            ) : null}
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
            label={INVOICE_CARD.preview}
            accessibilityLabel={`${INVOICE_CARD.preview} ${number}`}
            variant="secondary"
            size="sm"
            testID={`${id}-preview`}
            onPress={() => onPreview(invoice)}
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
          <View style={styles.statusGroup}>
            <View style={styles.status} testID={`${id}-status-box`}>
              <StatusBadge
                label={INVOICE_STATUS_LABELS[invoice.status]}
                tone={invoice.status === "paid" || invoice.status === "issued" ? "info" : "neutral"}
                testID={`${id}-status`}
              />
            </View>
            {visible.includes("restore-draft") ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={restoreToDraftLabel(number)}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                style={styles.restore}
                testID={`${id}-restore`}
                onPress={() => onRestoreDraft(invoice)}
              >
                <Icon name="rotate-ccw" size="sm" color="primary" />
              </Pressable>
            ) : null}
          </View>
        </View>
        <Text textStyle="body.sm" color="secondary" tabular testID={`${id}-meta`}>
          {metaParts
            .filter((part) => ukRules || part.kind !== "tax-year")
            .map(metaPartText)
            .join(META_SEPARATOR)}
        </Text>

        <View style={wide ? grid.grid : styles.totals} testID={`${id}-totals`}>
          <TotalRow
            label={
              entriesNotKept ? INVOICE_CARD.hoursAndEntries : invoiceHoursLabel(invoice.lineCount)
            }
            value={
              entriesNotKept
                ? INVOICE_CARD.entriesNotKept
                : hoursText(formatWorkLogHours(invoice.totalHours))
            }
            styles={styles}
            cell={cell}
            testID={`${id}-hours`}
          />
          <TotalRow
            label={INVOICE_CARD.subtotal}
            value={money(invoice.subtotal)}
            styles={styles}
            cell={cell}
            testID={`${id}-subtotal`}
          />
          {showVat ? (
            <>
              <TotalRow
                label={invoiceVatLabel(invoice.vatRatePct ?? null, vatNumber)}
                value={money(invoice.vatAmount)}
                styles={styles}
                cell={cell}
                testID={`${id}-vat`}
              />
              <TotalRow
                label={INVOICE_CARD.totalWithVat}
                value={money(invoice.total)}
                styles={styles}
                cell={cell}
                testID={`${id}-total`}
              />
            </>
          ) : (
            <TotalRow
              label={INVOICE_CARD.total}
              value={money(invoice.total)}
              styles={styles}
              cell={cell}
              testID={`${id}-total`}
            />
          )}
        </View>

        {notes ? (
          <Text textStyle="body.sm" color="secondary" testID={`${id}-notes`}>
            {notes.hasNotes ? invoiceNotesText(notes.text) : INVOICE_CARD.noNotes}
          </Text>
        ) : null}

        {visible.length > 0 ? (
          <View style={styles.actions}>{visible.map(renderAction)}</View>
        ) : null}
      </View>
    </Card>
  );
}

function TotalRow({
  label,
  value,
  styles,
  cell,
  testID,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
  /** On a wide page, the grid cell it fills: then the label sits over the figure, as web's. */
  cell: StyleProp<ViewStyle>;
  testID: string;
}) {
  return (
    <View
      style={cell ? [styles.totalCell, cell] : styles.totalRow}
      accessible
      accessibilityLabel={`${label}, ${value}`}
      testID={`${testID}-row`}
    >
      <Text textStyle="body.sm" color="secondary" wholeWords>
        {label}
      </Text>
      <Text textStyle="label.md" tabular style={styles.figure} testID={testID}>
        {value}
      </Text>
    </View>
  );
}
