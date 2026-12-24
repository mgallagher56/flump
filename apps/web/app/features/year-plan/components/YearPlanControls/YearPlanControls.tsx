import { YEAR_PLAN, yearStartOptions } from "@flump/copy/yearPlan";
import type { YearPlanBills } from "@flump/finance-engine";
import { Button, controlProps, FormField, SegmentedControl, Select } from "@repo/ui";
import type { FC } from "react";
import { controls, controlsHint, controlsRow, startField } from "./YearPlanControls.styles";

export interface YearPlanControlsProps {
  startMonth: number | null;
  onStartChange: (month: number | null) => void;
  /** Whole years after the one that holds this month. */
  yearsAhead: 0 | 1;
  onYearsAheadChange: (yearsAhead: 0 | 1) => void;
  bills: YearPlanBills;
  onBillsChange: (bills: YearPlanBills) => void;
  ukRules: boolean;
}

const NEXT_TWELVE = "next";

export const YearPlanControls: FC<YearPlanControlsProps> = ({
  startMonth,
  onStartChange,
  yearsAhead,
  onYearsAheadChange,
  bills,
  onBillsChange,
  ukRules,
}) => (
  <div className={controls()}>
    <div className={controlsRow()}>
      <FormField className={startField()} label={YEAR_PLAN.startLabel}>
        {(field) => (
          <Select
            {...controlProps(field)}
            onChange={({ target }) =>
              onStartChange(target.value === NEXT_TWELVE ? null : Number(target.value))
            }
            options={yearStartOptions(ukRules).map(({ month, label }) => ({
              value: month === null ? NEXT_TWELVE : String(month),
              label,
            }))}
            value={startMonth === null ? NEXT_TWELVE : String(startMonth)}
          />
        )}
      </FormField>
      <SegmentedControl
        aria-describedby="year-plan-bills-why"
        id="year-plan-bills"
        legend={YEAR_PLAN.billsLabel}
        onValueChange={onBillsChange}
        options={[
          { value: "landing", label: YEAR_PLAN.landing },
          { value: "spread", label: YEAR_PLAN.spread },
        ]}
        value={bills}
      />
      <Button
        id="year-plan-move"
        onClick={() => onYearsAheadChange(yearsAhead === 0 ? 1 : 0)}
        type="button"
        variant="secondary"
      >
        {yearsAhead === 0 ? YEAR_PLAN.yearAfter : YEAR_PLAN.yearBefore}
      </Button>
    </div>
    <p className={controlsHint()} id="year-plan-bills-why">
      {bills === "landing" ? YEAR_PLAN.landingWhy : YEAR_PLAN.spreadWhy}
    </p>
  </div>
);
