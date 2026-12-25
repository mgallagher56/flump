import type { BusinessPaymentDto } from "@flump/api-contract";
import {
  BUSINESS_PAGE as COPY,
  businessOwedWord,
  businessPaidLine,
  businessPaymentLine,
  businessRepaidLine,
} from "@flump/copy/business";
import { selectMonthBars } from "@flump/finance-engine/bar-history";
import {
  businessPaidAmounts,
  businessPaymentTotals,
  businessShare,
  isOwedBack,
} from "@flump/finance-engine/business-costs";
import { Receipt } from "@flump/icons/web";
import { Card, DataList, dataListRowLink, EmptyState, formatDate, PageSection } from "@repo/ui";
import type { DataListItem, PageAction } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { LazyHistoryBars } from "~/components/charts/LazyHistoryBars/LazyHistoryBars";
import { rowButton, rowLine } from "../BusinessView/BusinessView.styles";

export interface BusinessPaymentsProps {
  payments: ReadonlyArray<BusinessPaymentDto>;
  currency: string;
  /** Writes an amount in a currency, or in the person's own when none is given. */
  money: (amount: number, currency?: string) => string;
  /** Today in London, YYYY-MM-DD: the last month drawn. */
  today: string;
  addPayment: PageAction;
  nameOf: (memberId: string | null) => string | null;
  onOpen: (payment: BusinessPaymentDto) => void;
}

const NOUN = { one: "payment", other: "payments" };

/** Every payment the business has a record of, and what each month came to. */
export const BusinessPayments: FC<BusinessPaymentsProps> = ({
  payments,
  currency,
  money,
  today,
  addPayment,
  nameOf,
  onOpen,
}) => {
  const totals = businessPaymentTotals(payments);
  const valueProps = { currency, fractionDigits: 2 as const };

  const rowOf = (payment: BusinessPaymentDto): DataListItem => ({
    id: payment.id,
    label: (
      <button
        data-focus-managed=""
        className={cx(rowButton(), dataListRowLink())}
        type="button"
        onClick={() => onOpen(payment)}
      >
        {payment.name}
      </button>
    ),
    secondary: (
      <span className={rowLine()}>{businessPaymentLine(payment, { money, date: formatDate })}</span>
    ),
    value: businessShare(payment.amount, payment.sharePercent),
    valueProps,
    valueSecondary: isOwedBack(payment)
      ? businessOwedWord(nameOf(payment.paidByMemberId ?? null))
      : payment.repaidOn && businessRepaidLine(formatDate(payment.repaidOn)),
  });

  return (
    <PageSection
      description={
        payments.length > 0 ? (
          <span className={rowLine()}>{businessPaidLine(money(totals.paid), payments.length)}</span>
        ) : undefined
      }
      domain="budget"
      icon={Receipt}
      id="business-payments"
      pageActions={[addPayment]}
      title={COPY.allPaymentsTitle}
    >
      <LazyHistoryBars
        card
        bars={selectMonthBars(businessPaidAmounts(payments), today)}
        of="businessPayments"
        currency={currency}
        id="business-paid-each-month"
      />
      {payments.length > 0 ? (
        <Card grain="standard" padding="none">
          <DataList
            interactive
            items={payments.map(rowOf)}
            label={COPY.allPaymentsTitle}
            noun={NOUN}
          />
        </Card>
      ) : (
        <EmptyState
          description={COPY.noPaymentsDescription}
          headingLevel="h3"
          size="sm"
          title={COPY.noPaymentsTitle}
        />
      )}
    </PageSection>
  );
};
