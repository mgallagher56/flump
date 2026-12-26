import type { BusinessMoneyInDto, BusinessPaymentDto } from "@flump/api-contract";
import {
  BUSINESS_MONEY as COPY,
  businessMoneyInLine,
  businessMonthName,
  businessMonthSums,
  businessMonthWord,
} from "@flump/copy/businessMoney";
import { businessMonths } from "@flump/finance-engine/business-money";
import type { BusinessMonth } from "@flump/finance-engine/business-money";
import { ChartColumn, Coins } from "@flump/icons/web";
import { Card, DataList, dataListRowLink, EmptyState, formatDate, PageSection } from "@repo/ui";
import type { DataListItem, PageAction } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { rowButton, rowLine } from "../BusinessView/BusinessView.styles";

export interface BusinessMoneyInProps {
  /** Latest first. */
  moneyIn: ReadonlyArray<BusinessMoneyInDto>;
  payments: ReadonlyArray<BusinessPaymentDto>;
  /** The person's own currency. */
  currency: string;
  /** Writes an amount in the person's own currency. */
  money: (amount: number) => string;
  /** Today in London, YYYY-MM-DD: its month is the last one shown. */
  today: string;
  addMoneyIn: PageAction;
  onOpen: (moneyIn: BusinessMoneyInDto) => void;
}

const NOUN = { one: "record", other: "records" };
const MONTHS = { one: "month", other: "months" };

const hasAnything = ({ earned, paid, putIn }: BusinessMonth) => earned > 0 || paid > 0 || putIn > 0;

/** What came into the business, and each month's next to what was paid. */
export const BusinessMoneyIn: FC<BusinessMoneyInProps> = ({
  moneyIn,
  payments,
  currency,
  money,
  today,
  addMoneyIn,
  onOpen,
}) => {
  const valueProps = { currency, fractionDigits: 2 as const };
  const months = businessMonths({ payments, moneyIn }, today).filter(hasAnything);

  const rowOf = (item: BusinessMoneyInDto): DataListItem => ({
    id: item.id,
    label: (
      <button
        data-focus-managed=""
        className={cx(rowButton(), dataListRowLink())}
        type="button"
        onClick={() => onOpen(item)}
      >
        {item.name}
      </button>
    ),
    secondary: <span className={rowLine()}>{businessMoneyInLine(item, formatDate)}</span>,
    value: item.amount,
    valueProps,
  });
  const monthRow = (month: BusinessMonth): DataListItem => ({
    id: month.month,
    label: businessMonthName(month.month),
    secondary: <span className={rowLine()}>{businessMonthSums(month, money)}</span>,
    value: Math.abs(month.earned - month.paid),
    valueProps,
    valueSecondary: businessMonthWord(month),
  });

  return (
    <>
      <PageSection
        domain="budget"
        icon={Coins}
        id="business-money-in"
        pageActions={[addMoneyIn]}
        title={COPY.allTitle}
      >
        {moneyIn.length > 0 ? (
          <Card grain="standard" padding="none">
            <DataList interactive items={moneyIn.map(rowOf)} label={COPY.allTitle} noun={NOUN} />
          </Card>
        ) : (
          <EmptyState
            description={COPY.noneDescription}
            headingLevel="h3"
            size="sm"
            title={COPY.noneTitle}
          />
        )}
      </PageSection>
      {months.length > 0 ? (
        <PageSection
          description={COPY.monthsDescription}
          domain="budget"
          icon={ChartColumn}
          id="business-months"
          title={COPY.monthsTitle}
        >
          <Card grain="standard">
            <DataList
              items={months.map(monthRow)}
              label={COPY.monthsTitle}
              limit={6}
              noun={MONTHS}
            />
          </Card>
        </PageSection>
      ) : null}
    </>
  );
};
