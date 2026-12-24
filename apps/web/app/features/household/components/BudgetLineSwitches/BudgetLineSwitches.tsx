import type { HouseholdOwnBudgetLine } from "@flump/api-contract";
import {
  HOUSEHOLD_BUDGET,
  HOUSEHOLD_BUDGET_SHARING,
  ownLineWithoutAmount,
} from "@flump/copy/householdBudget";
import { Money, Switch } from "@repo/ui";
import type { FC } from "react";
import { getCategoryLabel } from "~/types/budget";
import {
  shareBalance,
  shareHeading,
  shareItem,
  shareList,
  shareMeta,
  shareNote,
} from "../WhatIShareSection/WhatIShareSection.styles";

export interface BudgetLineSwitchesProps {
  /** The person's own spending lines, never income. Null when they could not be read. */
  lines: ReadonlyArray<HouseholdOwnBudgetLine> | null;
  /** True while a change is being saved. */
  pending?: boolean;
  onChange?: (line: string, shared: boolean) => void;
}

/**
 * The person's own budget lines, each with a share switch that is off by default (E34 C5), under
 * the line that says what sharing one gives away. Income is never listed.
 */
export const BudgetLineSwitches: FC<BudgetLineSwitchesProps> = ({
  lines,
  pending = false,
  onChange,
}) => (
  <>
    <p className={shareHeading()}>{HOUSEHOLD_BUDGET_SHARING.title}</p>
    {lines === null ? (
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on the existing element; <output> is a form-associated element and would change the markup and accessibility tree.
      <p className={shareNote()} role="status">
        {HOUSEHOLD_BUDGET_SHARING.loadError}
      </p>
    ) : lines.length === 0 ? (
      <p className={shareNote()}>{HOUSEHOLD_BUDGET_SHARING.empty}</p>
    ) : (
      <>
        <p className={shareNote()} id="household-budget-lines-hint">
          {HOUSEHOLD_BUDGET_SHARING.hint}
        </p>
        <ul aria-label={HOUSEHOLD_BUDGET_SHARING.listLabel} className={shareList()}>
          {lines.map((line) => (
            <li className={shareItem()} key={line.line}>
              <Switch
                aria-label={`Share ${line.name}`}
                checked={line.shared}
                disabled={pending || !onChange}
                hint={
                  <span className={shareMeta()}>
                    <span>
                      {getCategoryLabel(line.category)}
                      {line.joint ? `, ${HOUSEHOLD_BUDGET.joint}` : ""}
                    </span>
                    <span aria-hidden="true">·</span>
                    {line.monthly === null ? (
                      <span>{ownLineWithoutAmount(line)}</span>
                    ) : (
                      <span>
                        <Money
                          className={shareBalance()}
                          currency={line.currency ?? undefined}
                          fractionDigits={2}
                          size="sm"
                          value={line.monthly}
                        />{" "}
                        {HOUSEHOLD_BUDGET.aMonth}
                      </span>
                    )}
                  </span>
                }
                id={`household-share-budget-line-${line.line}`}
                label={line.name}
                onChange={(event) => onChange?.(line.line, event.currentTarget.checked)}
              />
            </li>
          ))}
        </ul>
      </>
    )}
  </>
);
