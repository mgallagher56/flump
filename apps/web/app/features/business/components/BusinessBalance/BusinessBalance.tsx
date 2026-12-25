import type {
  BusinessBalance as Balance,
  BusinessCostDto,
  BusinessMoneyInDto,
  BusinessPaymentDto,
} from "@flump/api-contract";
import {
  BUSINESS_BALANCE as COPY,
  businessBalanceTyped,
  businessMonthsLine,
} from "@flump/copy/businessMoney";
import { businessBalanceToday, businessMonthsCovered } from "@flump/finance-engine/business-money";
import { Landmark } from "@flump/icons/web";
import { Button, Card, DataList, formatDate, PageSection } from "@repo/ui";
import type { FC } from "react";
import { rowLine } from "../BusinessView/BusinessView.styles";

export interface BusinessBalanceProps {
  /** As it was typed. Null until it is. */
  saved: Balance | null;
  payments: ReadonlyArray<BusinessPaymentDto>;
  moneyIn: ReadonlyArray<BusinessMoneyInDto>;
  costs: ReadonlyArray<BusinessCostDto>;
  currency: string;
  /** Writes an amount in the person's own currency. */
  money: (amount: number) => string;
  /** Today in London, YYYY-MM-DD. */
  today: string;
  onType: () => void;
}

/** What the business should have in the bank today, and how long its regular costs are covered. */
export const BusinessBalance: FC<BusinessBalanceProps> = ({
  saved,
  payments,
  moneyIn,
  costs,
  currency,
  money,
  today,
  onType,
}) => {
  const now = saved ? businessBalanceToday(saved, { payments, moneyIn }, today).amount : null;
  const months = now === null ? null : businessMonthsCovered(now, costs);
  return (
    <PageSection
      action={
        <Button id="business-balance-open" size="sm" variant="outline" onClick={onType}>
          {saved ? COPY.update : COPY.add}
        </Button>
      }
      description={saved ? COPY.description : COPY.noneDescription}
      domain="budget"
      icon={Landmark}
      id="business-balance"
      title={COPY.title}
    >
      {saved ? (
        <Card grain="standard">
          <DataList
            items={[
              {
                id: "business-balance-today",
                label: COPY.today,
                secondary: (
                  <span className={rowLine()}>
                    {businessBalanceTyped(money(saved.amount), formatDate(saved.date))}
                  </span>
                ),
                value: now,
                valueProps: { currency, fractionDigits: 2 },
              },
              ...(months === null
                ? []
                : [
                    {
                      id: "business-balance-months",
                      label: COPY.covered,
                      secondary: COPY.coveredExplain,
                      valueDisplay: <span className={rowLine()}>{businessMonthsLine(months)}</span>,
                    },
                  ]),
            ]}
            label={COPY.title}
          />
        </Card>
      ) : null}
    </PageSection>
  );
};
