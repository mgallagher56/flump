import { PENSION_PAYMENTS, pensionPaymentLines } from "@flump/copy/pensionPayments";
import type { PensionPaymentsSummary } from "@flump/finance-engine";
import { Plus } from "@flump/icons/web";
import { Button, Card, DataList, Icon } from "@repo/ui";
import type { FC } from "react";
import { action, body, group, text, title } from "./PensionPaymentsPanel.styles";

export interface PensionPaymentsPanelProps {
  /** The engine's figures for the year (`pensionPaymentsSummary`). */
  payments: PensionPaymentsSummary;
  onAdd: () => void;
}

const HEADING_ID = "pension-payments-heading";

/**
 * The year's payments into the person's own pension on Self Assessment: what they paid, the
 * provider's top-up, the two together and, with an estimate, the extra relief in the bill. The
 * phone's `PensionPaymentsCard` matches it.
 */
export const PensionPaymentsPanel: FC<PensionPaymentsPanelProps> = ({ payments, onAdd }) => {
  const { note } = payments;
  const figures = [
    { id: "paid", label: PENSION_PAYMENTS.paid, value: payments.paid },
    { id: "topUp", label: PENSION_PAYMENTS.topUp, value: payments.topUp },
    { id: "total", label: PENSION_PAYMENTS.total, value: payments.withTopUp },
    ...(note
      ? [{ id: "extraRelief", label: PENSION_PAYMENTS.extraRelief, value: note.extraRelief }]
      : []),
  ];
  const lines = note ? pensionPaymentLines(note, "page") : [PENSION_PAYMENTS.noEstimate];
  return (
    <Card
      aria-labelledby={HEADING_ID}
      as="section"
      data-testid="pension-payments"
      grain="standard"
      id="pension-payments"
      padding="lg"
    >
      <div className={body()}>
        <div className={group()}>
          <h2 className={title()} id={HEADING_ID}>
            {PENSION_PAYMENTS.title}
          </h2>
          <p className={text()}>{PENSION_PAYMENTS.description}</p>
        </div>
        <DataList
          items={figures.map((figure) => ({ ...figure, valueProps: { fractionDigits: 0 } }))}
          labelledBy={HEADING_ID}
        />
        {lines.length > 0 ? (
          <div className={group()}>
            {lines.map((line) => (
              <p className={text()} key={line}>
                {line}
              </p>
            ))}
          </div>
        ) : null}
        <Button className={action()} size="sm" type="button" variant="outline" onClick={onAdd}>
          <Icon icon={Plus} size="sm" stamp="small" />
          {PENSION_PAYMENTS.add}
        </Button>
      </div>
    </Card>
  );
};
