import { PAY_CHANGE_MAX, PAY_CHANGE_STEP } from "@flump/finance-engine";
import type { PayChange } from "@flump/finance-engine";
import {
  DataList,
  formatMoney,
  Heading,
  ResultBlock,
  SimulatorSplitLayout,
  SliderField,
  VisuallyHidden,
} from "@repo/ui";
import type { DataListItem } from "@repo/ui";
import type { FC } from "react";
import { PAY_PART_LABELS } from "../TakeHomeBreakdown/TakeHomeBreakdown";
import { outcome, outcomeUnit, partsHeading } from "./PayChangeTool.styles";

/** The deductions in the order the page's strip and table name them; take-home pay comes last. */
const DEDUCTIONS = ["incomeTax", "nationalInsurance", "pension", "studentLoan"] as const;

export interface PayChangeToolProps {
  /** The change in pay being tried, before tax, in pounds a year: below £0 for less pay. */
  change: number;
  /** The lowest change the slider allows for the saved salary (`payChangeMin`). */
  min: number;
  /** The engine's `selectPayChange` for the change, or null when it changes nothing. */
  payChange: PayChange | null;
  onChangeChange: (value: number) => void;
}

/**
 * "Change your pay": one input and one outcome in the zone's one result card (E17 5A), then the
 * changes each month in plain rows, from the engine's parts (pay before tax first, take-home pay
 * last; a part that does not change is left out). The savings forecast hand-over left on 20
 * December 2026 (owner).
 */
export const PayChangeTool: FC<PayChangeToolProps> = ({
  change,
  min,
  payChange,
  onChangeChange,
}) => {
  const monthly = payChange?.monthly ?? 0;
  const signed = { fractionDigits: 0, signDisplay: "always" } as const;
  const figure = formatMoney(monthly, signed);
  const rows: Array<DataListItem> = payChange
    ? [
        { id: "payBeforeTax", label: "Pay before tax", value: payChange.payBeforeTax },
        ...DEDUCTIONS.flatMap((k) =>
          payChange.parts[k] === 0
            ? []
            : [{ id: k, label: PAY_PART_LABELS[k], value: payChange.parts[k] }],
        ),
        {
          id: "takeHome",
          label: PAY_PART_LABELS.takeHome,
          value: payChange.parts.takeHome,
          total: true,
        },
      ].map((row) => ({ ...row, valueProps: signed }))
    : [];
  return (
    <SimulatorSplitLayout
      content={
        <div className={outcome()}>
          <ResultBlock
            figure={
              <>
                {/* The result's own figure style; the sign is read out as "plus" or "minus". */}
                <span aria-hidden={figure.spoken ? true : undefined}>{figure.text}</span>
                {figure.spoken ? <VisuallyHidden>{figure.spoken}</VisuallyHidden> : null}{" "}
                <span className={outcomeUnit()}>a month</span>
              </>
            }
            id="pay-change-outcome"
            label="Change in take-home pay"
          />
          {rows.length > 0 ? (
            <div>
              <Heading as="h3" className={partsHeading()} id="pay-change-parts" size="sm">
                Changes
              </Heading>
              <DataList items={rows} labelledBy="pay-change-parts" />
            </div>
          ) : null}
        </div>
      }
      contentLabel="Illustration result"
      controls={
        // A slider with an editable value pill, from the engine's lowest change for the saved
        // salary (below £0) up to PAY_CHANGE_MAX, in PAY_CHANGE_STEP steps; the pill takes any
        // figure in range, a minus included. The label names both directions, so a decrease is
        // found without a hint (owner, 20 December 2026: the minus hint left).
        <SliderField
          format="currency"
          label="Increase or decrease in pay a year, before tax"
          max={PAY_CHANGE_MAX}
          min={min}
          step={PAY_CHANGE_STEP}
          value={change}
          onChange={onChangeChange}
        />
      }
      controlsLabel="Illustration inputs"
    />
  );
};
