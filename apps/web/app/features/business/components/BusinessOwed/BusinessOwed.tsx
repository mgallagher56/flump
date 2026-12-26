import type { BusinessPaymentDto } from "@flump/api-contract";
import { BUSINESS_PAGE as COPY, businessOwedLabel, businessRepayLabel } from "@flump/copy/business";
import { owedByPerson } from "@flump/finance-engine/business-costs";
import { HandCoins } from "@flump/icons/web";
import { Button, Card, DataList, PageSection } from "@repo/ui";
import type { FC } from "react";

export interface BusinessOwedProps {
  payments: ReadonlyArray<BusinessPaymentDto>;
  currency: string;
  shared: boolean;
  nameOf: (memberId: string | null) => string | null;
  onRepay: (memberId: string | null) => void;
}

/** What the business owes for what was paid with somebody's own money. Nothing owed, nothing drawn. */
export const BusinessOwed: FC<BusinessOwedProps> = ({
  payments,
  currency,
  shared,
  nameOf,
  onRepay,
}) => {
  const owed = owedByPerson(payments);
  const [first] = owed;
  if (!first) {
    return null;
  }
  const title = shared ? COPY.owedToAllTitle : COPY.owedTitle;
  const repay = (memberId: string | null) => (
    <Button
      aria-label={shared ? businessRepayLabel(nameOf(memberId)) : undefined}
      id={`business-repay-open${shared ? `-${memberId ?? "owner"}` : ""}`}
      size="sm"
      variant="outline"
      onClick={() => onRepay(memberId)}
    >
      {COPY.repay}
    </Button>
  );
  return (
    <PageSection
      action={shared ? undefined : repay(first.memberId)}
      description={shared ? COPY.owedToAllDescription : COPY.owedDescription}
      domain="budget"
      icon={HandCoins}
      id="business-owed"
      title={title}
    >
      <Card grain="standard">
        <DataList
          items={owed.map(({ memberId, owedBack, owedCount }) => ({
            id: `business-owed-${memberId ?? "owner"}`,
            label: businessOwedLabel(owedCount, nameOf(memberId)),
            secondary: shared ? repay(memberId) : undefined,
            value: owedBack,
            valueProps: { currency, fractionDigits: 2 },
          }))}
          label={title}
        />
      </Card>
    </PageSection>
  );
};
