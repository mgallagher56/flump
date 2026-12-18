import { PAY_CHANGE_MAX, PAY_CHANGE_STEP } from "@flump/finance-engine";
import type { PayChange } from "@flump/finance-engine";
import {
  Button,
  DataList,
  formatMoney,
  Heading,
  Icon,
  ResultBlock,
  SimulatorSplitLayout,
  SliderField,
  VisuallyHidden,
} from "@repo/ui";
import type { DataListItem } from "@repo/ui";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { PAY_PART_LABELS } from "../TakeHomeBreakdown/TakeHomeBreakdown";
import { actionNote, actionRow, outcome, outcomeUnit, partsHeading } from "./PayChangeTool.styles";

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
  /**
   * Opens the savings forecast with the change in monthly take-home pay: added to what you save
   * for a rise, taken off it for less pay (never saves).
   */
  onTryInSavings: (monthly: number) => void;
}

/**
 * "Change your pay": one input and one outcome in the zone's one result card (E17 5A), then what
 * changes each month in plain rows, from the engine's parts (pay before tax first, take-home
 * pay last; a part that does not change is left out). Any change can be tried in the savings
 * forecast: a rise is added to what you save, less pay is taken off it (never below £0 a month).
 */
export const PayChangeTool: FC<PayChangeToolProps> = ({
  change,
  min,
  payChange,
  onChangeChange,
  onTryInSavings,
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
                What changes each month
              </Heading>
              <DataList items={rows} labelledBy="pay-change-parts" />
            </div>
          ) : null}
          {monthly !== 0 ? (
            <div className={actionRow()}>
              <Button size="sm" variant="outline" onClick={() => onTryInSavings(monthly)}>
                Try this in your savings forecast
                <Icon icon={ArrowRight} size="sm" />
              </Button>
              <p className={actionNote()}>
                {`Opens your savings forecast with this ${formatMoney(Math.abs(monthly), { fractionDigits: 0 }).text} a month ${monthly > 0 ? "added to" : "taken off"} what you save. Your saved figures do not change.`}
              </p>
            </div>
          ) : null}
        </div>
      }
      contentLabel="Illustration result"
      controls={
        // A slider with an editable value pill, from the engine's lowest change for the saved
        // salary up to PAY_CHANGE_MAX, in PAY_CHANGE_STEP steps; the pill takes any figure in
        // range, a minus included.
        <SliderField
          format="currency"
          helperText="For less pay, use a minus, such as -£5,000."
          label="Change in pay a year, before tax"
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
