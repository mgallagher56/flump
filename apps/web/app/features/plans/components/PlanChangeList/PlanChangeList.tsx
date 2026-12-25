import { PLAN_A_CHANGE, PLAN_USE, planChangeWords } from "@flump/copy/planAChange";
import type { PlanChange, PlanChangeStatus } from "@flump/finance-engine/plans";
import { Button } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import type { PlanUseStep } from "../../planUse";
import { changeList } from "./PlanChangeList.styles";

const STATUS_WORDS: Readonly<Record<PlanChangeStatus, string | null>> = {
  counted: null,
  lineGone: PLAN_USE.gone,
  outside: PLAN_USE.outside,
};

const changeName = (change: PlanChange): string =>
  change.kind === "add" ? change.name : change.lineName;

export interface PlanChangeListProps {
  labelledBy: string;
  changes: ReadonlyArray<PlanChange>;
  status: ReadonlyMap<string, PlanChangeStatus>;
  stepOf: (change: PlanChange) => PlanUseStep | null;
  busy: boolean;
  onEdit: (change: PlanChange) => void;
  onRemove: (change: PlanChange) => void;
}

interface ChangeRowProps {
  change: PlanChange;
  status: PlanChangeStatus;
  step: PlanUseStep | null;
  busy: boolean;
  onEdit: (change: PlanChange) => void;
  onRemove: (change: PlanChange) => void;
}

const ChangeRow: FC<ChangeRowProps> = ({ change, status, step, busy, onEdit, onRemove }) => {
  const classes = changeList();
  const [asked, setAsked] = useState(false);
  const noteRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (asked) {
      noteRef.current?.focus();
    }
  }, [asked]);
  const name = changeName(change);
  const useLabel = PLAN_USE.useName(name);
  const statusWords = STATUS_WORDS[status];
  const use = statusWords === null ? step : null;
  return (
    <li
      className={classes.item}
      data-testid={`plan-change-${change.id}`}
      id={`plan-change-${change.id}`}
    >
      <p className={classes.words}>{planChangeWords(change)}</p>
      {statusWords === null ? null : <p className={classes.note}>{statusWords}</p>}
      {use?.kind === "words" && asked ? (
        <p className={classes.note} ref={noteRef} tabIndex={-1}>
          {use.words}{" "}
          {use.link ? (
            <Link className={classes.link} to={use.link.to}>
              {use.link.label}
            </Link>
          ) : null}
        </p>
      ) : null}
      {busy ? null : (
        <div className={classes.actions}>
          {use?.kind === "budget" ? (
            <Button asChild size="sm" variant="outline">
              <Link aria-label={useLabel} to={use.to}>
                {PLAN_USE.use}
              </Link>
            </Button>
          ) : null}
          {use?.kind === "words" ? (
            <Button
              aria-label={useLabel}
              size="sm"
              type="button"
              variant="outline"
              onClick={() => setAsked(true)}
            >
              {PLAN_USE.use}
            </Button>
          ) : null}
          <div className={classes.actions}>
            <Button
              aria-label={PLAN_A_CHANGE.editChange(name)}
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => onEdit(change)}
            >
              {PLAN_A_CHANGE.edit}
            </Button>
            <Button
              aria-label={PLAN_A_CHANGE.removeChange(name)}
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => onRemove(change)}
            >
              {PLAN_A_CHANGE.remove}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
};

export const PlanChangeList: FC<PlanChangeListProps> = ({
  labelledBy,
  changes,
  status,
  stepOf,
  ...row
}) => (
  <ul aria-labelledby={labelledBy} className={changeList().list}>
    {changes.map((change) => (
      <ChangeRow
        {...row}
        change={change}
        key={change.id}
        status={status.get(change.id) ?? "counted"}
        step={stepOf(change)}
      />
    ))}
  </ul>
);
