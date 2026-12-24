import type { BusinessPaymentDto } from "@flump/api-contract";
import { BUSINESS_PAGE as COPY, businessOwedLabel } from "@flump/copy/business";
import { businessPaymentTotals } from "@flump/finance-engine/business-costs";
import { HandCoins } from "@flump/icons/web";
import { Button, Card, DataList, PageSection } from "@repo/ui";
import type { FC } from "react";

export interface BusinessOwedProps {
  payments: ReadonlyArray<BusinessPaymentDto>;
  /** The person's own currency. */
  currency: string;
  onRepay: () => void;
}

/** What the business owes the person for what they paid with their own money. Nothing owed, nothing drawn. */
export const BusinessOwed: FC<BusinessOwedProps> = ({ payments, currency, onRepay }) => {
  const { owedBack, owedCount } = businessPaymentTotals(payments);
  if (owedCount === 0) {
    return null;
  }
  return (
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
              label: businessOwedLabel(owedCount),
              value: owedBack,
              valueProps: { currency, fractionDigits: 2 },
            },
          ]}
          label={COPY.owedTitle}
        />
      </Card>
    </PageSection>
  );
};
