import type { BusinessPaymentDto } from "@flump/api-contract";
import {
  BUSINESS_PAGE as COPY,
  businessOwedLabel,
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
import { HandCoins, Receipt } from "@flump/icons/web";
import {
  Button,
  Card,
  DataList,
  dataListRowLink,
  EmptyState,
  formatDate,
  PageSection,
} from "@repo/ui";
import type { DataListItem, PageAction } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC, ReactNode } from "react";
import { LazyHistoryBars } from "~/components/charts/LazyHistoryBars/LazyHistoryBars";
import { rowButton, rowLine } from "../BusinessView/BusinessView.styles";

export interface BusinessPaymentsProps {
  /** Latest first. */
  payments: ReadonlyArray<BusinessPaymentDto>;
  /** The person's own currency. */
  currency: string;
  /** Writes an amount in a currency, or in the person's own when none is given. */
  money: (amount: number, currency?: string) => string;
  /** Today in London, YYYY-MM-DD: the last month drawn. */
  today: string;
  addPayment: PageAction;
  /** What went wrong with the last payment's receipt, said where the payment is. */
  notice?: ReactNode;
  onOpen: (payment: BusinessPaymentDto) => void;
  onRepay: () => void;
}

const NOUN = { one: "payment", other: "payments" };

/** What the business owes the person, and every payment it has a record of. */
export const BusinessPayments: FC<BusinessPaymentsProps> = ({
  payments,
  currency,
  money,
  today,
  addPayment,
  notice,
  onOpen,
  onRepay,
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
      ? COPY.owed
      : payment.repaidOn && businessRepaidLine(formatDate(payment.repaidOn)),
  });

  return (
    <>
      {totals.owedCount > 0 ? (
        <PageSection
          action={
            <Button id="business-repay-open" size="sm" variant="outline" onClick={onRepay}>
              {COPY.repay}
            </Button>
          }
          description={COPY.owedDescription}
          domain="budget"
          icon={HandCoins}
          id="business-owed"
          title={COPY.owedTitle}
        >
          <Card grain="standard">
            <DataList
              items={[
                {
                  id: "business-owed-total",
                  label: businessOwedLabel(totals.owedCount),
                  value: totals.owedBack,
                  valueProps,
                },
              ]}
              label={COPY.owedTitle}
            />
          </Card>
        </PageSection>
      ) : null}
      <PageSection
        description={
          payments.length > 0 ? (
            <span className={rowLine()}>
              {businessPaidLine(money(totals.paid), payments.length)}
            </span>
          ) : undefined
        }
        domain="budget"
        icon={Receipt}
        id="business-payments"
        pageActions={[addPayment]}
        title={COPY.paymentsTitle}
      >
        {notice}
        <LazyHistoryBars
          card
          bars={selectMonthBars(businessPaidAmounts(payments), today)}
          of="businessPayments"
          currency={currency}
          id="business-paid-each-month"
        />
        {payments.length > 0 ? (
          <Card grain="standard">
            <DataList
              interactive
              items={payments.map(rowOf)}
              label={COPY.paymentsTitle}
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
    </>
  );
};
