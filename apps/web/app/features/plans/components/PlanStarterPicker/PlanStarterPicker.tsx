import {
  PLAN_NEXT_YEAR_FORM,
  PLAN_STARTER_DETAIL,
  PLAN_STARTER_NAME,
} from "@flump/copy/planAChange";
import type { PlanStarter } from "@flump/finance-engine/plans";
import type { FC } from "react";
import { starterPicker } from "./PlanStarterPicker.styles";

export interface PlanStarterPickerProps {
  labelledBy: string;
  starters: ReadonlyArray<PlanStarter>;
  onPick: (starter: PlanStarter) => void;
  onNextYear?: (() => void) | undefined;
}

export const PlanStarterPicker: FC<PlanStarterPickerProps> = ({
  labelledBy,
  starters,
  onPick,
  onNextYear,
}) => {
  const classes = starterPicker();
  const starter = (
    id: PlanStarter | "nextYear",
    { name, detail }: { name: string; detail: string },
    onClick: () => void,
  ) => (
    <li key={id}>
      <button
        className={classes.starter}
        data-testid={`plan-starter-${id}`}
        id={`plan-starter-${id}`}
        type="button"
        onClick={onClick}
      >
        <span className={classes.name}>{name}</span>
        <span className={classes.detail}>{detail}</span>
      </button>
    </li>
  );
  return (
    <ul aria-labelledby={labelledBy} className={classes.list}>
      {onNextYear ? starter("nextYear", PLAN_NEXT_YEAR_FORM, onNextYear) : null}
      {starters.map((id) =>
        starter(id, { name: PLAN_STARTER_NAME[id], detail: PLAN_STARTER_DETAIL[id] }, () =>
          onPick(id),
        ),
      )}
    </ul>
  );
};
