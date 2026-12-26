import { PAYMENTS_CARD } from "@flump/copy/budgetPayments";
import { selectBudgetPayments } from "@flump/finance-engine";
import type { BudgetMonth, FinancialPicture } from "@flump/finance-engine";
import { ordinalDay } from "@flump/format";
import { CalendarDays } from "@flump/icons/web";
import { Card, DataList, PageSection } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { paymentDate } from "./BudgetPayments.styles";

export interface BudgetPaymentsProps {
  rows: FinancialPicture["budgetRowsEveryMonth"];
  month: BudgetMonth;
}

export const BudgetPayments: FC<BudgetPaymentsProps> = ({ rows, month }) => {
  const { payments, withoutDay } = useMemo(() => selectBudgetPayments(rows, month), [rows, month]);
  if (payments.length === 0) {
    return null;
  }
  return (
    <PageSection
      description={PAYMENTS_CARD.description(month, withoutDay)}
      domain="budget"
      icon={CalendarDays}
      id="budget-payments"
      title={PAYMENTS_CARD.title}
    >
      <Card grain="standard" padding="lg">
        <DataList
          items={payments.map(({ id, name, day, amount }) => ({
            id,
            label: name,
            secondary: <span className={paymentDate()}>{ordinalDay(day)}</span>,
            value: amount,
            valueProps: { fractionDigits: 2 as const, size: "sm" as const },
          }))}
          label={PAYMENTS_CARD.title}
          noun={PAYMENTS_CARD.payment}
        />
      </Card>
    </PageSection>
  );
};
