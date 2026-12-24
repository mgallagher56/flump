import {
  INVOICE_CARD,
  INVOICE_PDF,
  INVOICE_STATUS_LABELS,
  META_SEPARATOR,
  previewInvoiceTitle,
  ratePerHour,
  subtotalWithHours,
} from "@flump/copy/invoicing";
import { buildInvoicePrintModel } from "@flump/finance-engine/invoicing";
import type {
  InvoicePrintModel,
  InvoicingPageInvoice,
  InvoicingPageSettings,
} from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { useMemo, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { LARGE_TEXT_SCALE, useTextScale } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./InvoicePreview.styles";

export interface InvoicePreviewProps {
  invoice: InvoicingPageInvoice;
  settings: Pick<
    InvoicingPageSettings,
    "businessName" | "businessAddress" | "businessEmail" | "vatNumber"
  >;
  pdf?: "idle" | "busy" | "failed";
  onShare: (options: { showExtraDetail: boolean }) => void;
  onClose: () => void;
  testID?: string;
}

type Styles = ReturnType<typeof createStyles>;

const TABLE_FROM = 560;

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

const displayDate = (iso: string) => formatDate(iso, { placeholder: iso });

export function InvoicePreview({
  invoice,
  settings,
  pdf = "idle",
  onShare,
  onClose,
  testID = "invoice-preview",
}: InvoicePreviewProps) {
  const theme = useTheme();
  const textScale = useTextScale();
  const table =
    useWindowDimensions().width >= TABLE_FROM * textScale && textScale < LARGE_TEXT_SCALE;
  const styles = useMemo(() => createStyles(theme, table, textScale), [theme, table, textScale]);
  const [showExtraDetail, setShowExtraDetail] = useState(false);
  const model = useMemo(
    () => buildInvoicePrintModel(invoice, settings, { showExtraDetail }),
    [invoice, settings, showExtraDetail],
  );
  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.intro}>
        <Text accessibilityRole="header" textStyle="heading.md">
          {previewInvoiceTitle(model.invoiceNumber)}
        </Text>
        <Text color="secondary">{INVOICE_PDF.shareDescription}</Text>
      </View>
      <TickBox
        label={INVOICE_PDF.showExtraDetail}
        hint={model.hasExtraDetail ? INVOICE_PDF.extraDetailHint : INVOICE_PDF.noExtraDetail}
        checked={showExtraDetail}
        disabled={!model.hasExtraDetail}
        onChange={setShowExtraDetail}
        testID={`${testID}-extra-detail`}
      />
      <Paper model={model} styles={styles} table={table} testID={`${testID}-paper`} />
      {pdf === "failed" ? (
        <InlineAlert message={INVOICE_CARD.sharePdfFailed} testID={`${testID}-share-pdf-error`} />
      ) : null}
      <View style={styles.actions}>
        <Button
          label={INVOICE_CARD.sharePdf}
          pending={pdf === "busy"}
          testID={`${testID}-share-pdf`}
          onPress={() => onShare({ showExtraDetail })}
        />
        <Button
          label={INVOICE_PDF.close}
          variant="ghost"
          testID={`${testID}-close`}
          onPress={onClose}
        />
      </View>
    </View>
  );
}

function Paper({
  model,
  styles,
  table,
  testID,
}: {
  model: InvoicePrintModel;
  styles: Styles;
  table: boolean;
  testID: string;
}) {
  const rateColumn = model.rate.kind === "perLine";
  const paid = model.status === "paid";
  const facts: Array<[string, string]> = [
    [INVOICE_PDF.issueDate, displayDate(model.issueDate)],
    [INVOICE_PDF.dueDate, displayDate(model.dueDate)],
  ];
  if (model.paidDate) {
    facts.push([INVOICE_PDF.paidDate, displayDate(model.paidDate)]);
  }
  if (model.status === "draft" || model.status === "void") {
    facts.push([INVOICE_PDF.status, INVOICE_STATUS_LABELS[model.status]]);
  }
  if (model.rate.kind === "single") {
    facts.push([INVOICE_PDF.rate, ratePerHour(model.rate.hourlyRateFormatted)]);
  }
  facts.push([paid ? INVOICE_PDF.amountPaid : INVOICE_PDF.amountDue, model.totalFormatted]);

  return (
    <View style={styles.paper} testID={testID}>
      <View style={styles.header}>
        <View style={styles.stack}>
          <Text textStyle="heading.sm" style={styles.ink}>
            {model.businessName}
          </Text>
          <Muted text={model.businessAddress} styles={styles} />
          <Muted text={model.businessEmail} styles={styles} />
          <Muted
            text={model.vatNumber ? `${INVOICE_PDF.vatNumber} ${model.vatNumber}` : null}
            styles={styles}
          />
        </View>
        <View style={styles.title}>
          <Text textStyle="heading.lg" style={styles.ink}>
            {INVOICE_PDF.invoice}
          </Text>
          <Text textStyle="label.md" style={styles.ink}>
            {model.invoiceNumber}
          </Text>
        </View>
      </View>

      <View style={styles.details}>
        <View style={[styles.stack, styles.half]}>
          <Text textStyle="label.sm" style={styles.muted}>
            {INVOICE_PDF.billTo}
          </Text>
          <Text textStyle="label.md" style={styles.ink}>
            {model.clientName}
          </Text>
          <Muted text={model.clientEmail} styles={styles} />
          <Muted text={model.clientAddress} styles={styles} />
        </View>
        <View style={[styles.facts, styles.half]}>
          {facts.map(([term, value]) => (
            <View
              key={term}
              style={styles.fact}
              accessible
              accessibilityLabel={`${term}, ${value}`}
            >
              <Text textStyle="label.sm" style={styles.muted}>
                {term}
              </Text>
              <Text textStyle="label.md" tabular style={styles.ink}>
                {value}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View>
        {table ? <TableHead rateColumn={rateColumn} styles={styles} /> : null}
        {model.lines.map((line) => {
          const date = displayDate(line.date);
          const hours = `${line.hoursFormatted} ${INVOICE_PDF.hours.toLowerCase()}`;
          const rate = rateColumn ? ratePerHour(line.hourlyRateFormatted) : null;
          return (
            <View
              key={line.id}
              style={styles.line}
              accessible
              accessibilityLabel={[
                line.description,
                line.detail,
                date,
                hours,
                rate,
                line.amountFormatted,
              ]
                .filter(Boolean)
                .join(", ")}
              testID={`${testID}-line-${line.id}`}
            >
              {table ? (
                <Text textStyle="body.sm" tabular style={[styles.date, styles.muted]}>
                  {date}
                </Text>
              ) : null}
              <View style={styles.words}>
                <Text textStyle="body.sm" style={styles.ink}>
                  {line.description}
                </Text>
                {line.detail ? (
                  <Text textStyle="body.sm" style={styles.muted}>
                    {line.detail}
                  </Text>
                ) : null}
                {table ? null : (
                  <Text textStyle="body.sm" tabular style={styles.muted}>
                    {[date, hours, rate].filter(Boolean).join(META_SEPARATOR)}
                  </Text>
                )}
              </View>
              {table ? (
                <Text textStyle="body.sm" style={[styles.figure, styles.hours, styles.muted]}>
                  {line.hoursFormatted}
                </Text>
              ) : null}
              {table && rateColumn ? (
                <Text textStyle="body.sm" style={[styles.figure, styles.muted]}>
                  {line.hourlyRateFormatted}
                </Text>
              ) : null}
              <Text textStyle="body.sm" style={[styles.figure, styles.ink]}>
                {line.amountFormatted}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.totals}>
        <Total
          term={
            model.totalHoursFormatted === null
              ? INVOICE_PDF.subtotal
              : subtotalWithHours(model.totalHoursFormatted)
          }
          amount={model.subtotalFormatted}
          styles={styles}
        />
        {model.vatLabel ? (
          <Total term={model.vatLabel} amount={model.vatAmountFormatted} styles={styles} />
        ) : null}
        <Total
          term={paid ? INVOICE_PDF.totalPaid : INVOICE_PDF.totalDue}
          amount={model.totalFormatted}
          grand
          styles={styles}
        />
      </View>

      {model.notes ? (
        <View style={styles.payment}>
          <Text textStyle="label.sm" style={styles.muted}>
            {INVOICE_PDF.paymentDetails}
          </Text>
          <Muted text={model.notes} styles={styles} />
        </View>
      ) : null}
    </View>
  );
}

function Muted({ text, styles }: { text: string | null; styles: Styles }) {
  return text ? (
    <Text textStyle="body.sm" style={styles.muted}>
      {text}
    </Text>
  ) : null;
}

function TableHead({ rateColumn, styles }: { rateColumn: boolean; styles: Styles }) {
  return (
    <View style={[styles.line, styles.headLine]} {...HIDDEN}>
      <Text textStyle="label.sm" style={[styles.date, styles.muted]}>
        {INVOICE_PDF.date}
      </Text>
      <View style={styles.words}>
        <Text textStyle="label.sm" style={styles.muted}>
          {INVOICE_PDF.description}
        </Text>
      </View>
      {[INVOICE_PDF.hours, ...(rateColumn ? [INVOICE_PDF.rate] : []), INVOICE_PDF.amount].map(
        (heading) => (
          <Text
            key={heading}
            textStyle="label.sm"
            style={[
              styles.figure,
              heading === INVOICE_PDF.hours ? styles.hours : null,
              styles.muted,
            ]}
          >
            {heading}
          </Text>
        ),
      )}
    </View>
  );
}

function Total({
  term,
  amount,
  grand = false,
  styles,
}: {
  term: string;
  amount: string;
  grand?: boolean;
  styles: Styles;
}) {
  const ink = grand ? styles.ink : styles.muted;
  return (
    <View
      style={[styles.total, grand ? styles.grand : null]}
      accessible
      accessibilityLabel={`${term}, ${amount}`}
    >
      <Text textStyle={grand ? "label.md" : "body.sm"} style={ink}>
        {term}
      </Text>
      <Text textStyle={grand ? "label.md" : "body.sm"} tabular style={ink}>
        {amount}
      </Text>
    </View>
  );
}
