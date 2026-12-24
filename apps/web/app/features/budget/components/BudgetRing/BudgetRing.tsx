import { CATEGORIES, shareOfGoingOut } from "@flump/copy/budget";
import type { BudgetGroupKey, BudgetRingSlice } from "@flump/finance-engine";
import { Money } from "@repo/ui";
import type { FC } from "react";
import { BUDGET_SLICE_TONE } from "../../budgetSliceTone";
import { budgetRing } from "./BudgetRing.styles";

const SIZE = 236;
const THICKNESS = 20;
const CHOSEN_THICKNESS = 29;
const HIT_THICKNESS = 44;
const GAP = 3;
const RADIUS = (SIZE - CHOSEN_THICKNESS) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

export interface BudgetRingProps {
  slices: ReadonlyArray<BudgetRingSlice>;
  goingOut: number;
  /** The chosen slice, thicker, with its figures in the middle. */
  chosen: BudgetGroupKey | null;
  nameFor: (key: BudgetGroupKey) => string;
  onChoose: (key: BudgetGroupKey) => void;
}

/** Going out split by category. The list beside it is its key and holds every figure in words. */
export const BudgetRing: FC<BudgetRingProps> = ({
  slices,
  goingOut,
  chosen,
  nameFor,
  onChoose,
}) => {
  const slots = budgetRing();
  const slice = slices.find(({ key }) => key === chosen);
  return (
    <div aria-hidden="true" className={slots.root} data-testid="budget-ring" id="budget-ring">
      <svg aria-hidden="true" className={slots.svg} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        {slices.map(({ key, start, end }) => {
          const arc = {
            cx: SIZE / 2,
            cy: SIZE / 2,
            r: RADIUS,
            strokeDasharray: `${(end - start) * LENGTH - GAP} ${LENGTH}`,
            strokeDashoffset: -(start * LENGTH + GAP / 2),
          };
          return (
            <g key={key}>
              <circle
                {...arc}
                className={slots.slice}
                data-testid={`budget-ring-slice-${key}`}
                id={`budget-ring-slice-${key}`}
                data-tile-tone={BUDGET_SLICE_TONE[key]}
                strokeWidth={key === chosen ? CHOSEN_THICKNESS : THICKNESS}
              />
              <circle
                {...arc}
                className={slots.hit}
                data-testid={`budget-ring-hit-${key}`}
                id={`budget-ring-hit-${key}`}
                strokeWidth={HIT_THICKNESS}
                onClick={() => onChoose(key)}
              />
            </g>
          );
        })}
      </svg>
      <div className={slots.middle} data-testid="budget-ring-middle" id="budget-ring-middle">
        <p className={slots.label}>{slice ? nameFor(slice.key) : CATEGORIES.goingOut}</p>
        <p className={slots.amount}>
          <Money size="inherit" value={slice ? slice.monthly : goingOut} />
        </p>
        <p className={slots.label}>
          {slice ? shareOfGoingOut(slice.share.label) : CATEGORIES.aMonth}
        </p>
      </div>
    </div>
  );
};
