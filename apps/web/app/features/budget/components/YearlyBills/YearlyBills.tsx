import { budgetMonthLabel, perFrequency } from "@flump/copy/budget";
import { BILLS_CARD, DUE_MONTHS } from "@flump/copy/budgetBills";
import { selectBudgetBills } from "@flump/finance-engine";
import type { BudgetMonth, FinancialPicture } from "@flump/finance-engine";
import { CalendarDays } from "@flump/icons/web";
import { Button, Card, DataList, Money, PageSection } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { yearlyBills } from "./YearlyBills.styles";

export interface YearlyBillsProps {
  rows: FinancialPicture["budgetRowsEveryMonth"];
  month: BudgetMonth;
  onAddMonths?: (id: string) => void;
}

export const YearlyBills: FC<YearlyBillsProps> = ({ rows, month, onAddMonths }) => {
  const slots = yearlyBills();
  const bills = useMemo(() => selectBudgetBills(rows, month), [rows, month]);
  const due = bills.months.flatMap((ahead) =>
    ahead.bills.map((bill) => ({
      id: `${ahead.month}-${bill.id}`,
      label: bill.name,
      secondary: budgetMonthLabel(ahead.month),
      value: bill.amount,
      valueProps: { fractionDigits: 0 as const, size: "sm" as const },
    })),
  );
  const noMonth = onAddMonths ? bills.noMonth : [];
  if (due.length === 0 && noMonth.length === 0) {
    return null;
  }

  return (
    <PageSection
      description={BILLS_CARD.description}
      domain="budget"
      icon={CalendarDays}
      id="budget-yearly-bills"
      title={BILLS_CARD.title}
    >
      <Card grain="standard" padding="lg">
        <div className={slots.root}>
          {due.length > 0 ? (
            <>
              <div className={slots.setAside}>
                <p className={slots.label}>{BILLS_CARD.setAside}</p>
                <Money fractionDigits={0} size="lg" value={bills.monthly} />
                <p className={slots.note}>
                  {bills.startingAmount > 0 ? (
                    <>
                      <Money fractionDigits={0} size="sm" value={bills.startingAmount} />{" "}
                      {BILLS_CARD.startingAmountAfter}
                    </>
                  ) : (
                    BILLS_CARD.covered
                  )}
                </p>
              </div>
              <DataList items={due} label={BILLS_CARD.title} noun={BILLS_CARD.bill} />
            </>
          ) : null}
          {noMonth.length > 0 && onAddMonths ? (
            <div className={slots.group}>
              <h3 className={slots.heading} id="budget-bills-no-month">
                {BILLS_CARD.noMonthTitle}
              </h3>
              <p className={slots.note}>{BILLS_CARD.noMonthDescription}</p>
              <DataList
                items={noMonth.map((bill) => ({
                  id: bill.id,
                  label: bill.name,
                  secondary: (
                    <>
                      <Money fractionDigits={0} size="sm" value={bill.amount} />{" "}
                      {perFrequency("annual")}
                    </>
                  ),
                  valueDisplay: (
                    <Button
                      aria-label={`${DUE_MONTHS.add}, ${bill.name}`}
                      data-testid={`budget-bill-add-months-${bill.id}`}
                      id={`budget-bill-add-months-${bill.id}`}
                      size="sm"
                      variant="link"
                      onClick={() => onAddMonths(bill.id)}
                    >
                      {DUE_MONTHS.add}
                    </Button>
                  ),
                }))}
                labelledBy="budget-bills-no-month"
                noun={BILLS_CARD.bill}
              />
            </div>
          ) : null}
        </div>
      </Card>
    </PageSection>
  );
};
