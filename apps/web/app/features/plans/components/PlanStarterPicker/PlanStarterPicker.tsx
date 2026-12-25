import { PLAN_STARTER_DETAIL, PLAN_STARTER_NAME } from "@flump/copy/planAChange";
import { PLAN_STARTERS } from "@flump/finance-engine/plans";
import type { PlanStarter } from "@flump/finance-engine/plans";
import type { FC } from "react";
import { starterPicker } from "./PlanStarterPicker.styles";

export interface PlanStarterPickerProps {
  labelledBy: string;
  onPick: (starter: PlanStarter) => void;
}

export const PlanStarterPicker: FC<PlanStarterPickerProps> = ({ labelledBy, onPick }) => {
  const classes = starterPicker();
  return (
    <ul aria-labelledby={labelledBy} className={classes.list}>
      {PLAN_STARTERS.map((starter) => (
        <li key={starter}>
          <button
            className={classes.starter}
            data-testid={`plan-starter-${starter}`}
            id={`plan-starter-${starter}`}
            type="button"
            onClick={() => onPick(starter)}
          >
            <span className={classes.name}>{PLAN_STARTER_NAME[starter]}</span>
            <span className={classes.detail}>{PLAN_STARTER_DETAIL[starter]}</span>
          </button>
        </li>
      ))}
    </ul>
  );
};
