import {
  budgetChangeText,
  budgetDatesText,
  budgetMonthLabel,
  DATED_LINES,
  entryCount,
} from "@flump/copy/budget";
import { budgetEntryShownMonthly } from "@flump/finance-engine";
import type { BudgetMonth, BudgetMonthChange } from "@flump/finance-engine";
import { CalendarDays } from "@flump/icons/web";
import { Card, CollapsibleSection, DataList, PageSection } from "@repo/ui";
import type { DataListItem } from "@repo/ui";
import type { FC } from "react";
import type { BudgetEntry } from "~/types/budget";
import { changesAhead } from "./DatedBudgetLines.styles";

export interface DatedBudgetLinesProps {
  /** The next 12 months in which a line starts, ends or changes (`selectBudgetChangesAhead`). */
  changes: ReadonlyArray<BudgetMonthChange>;
  /** Lines yet to start, soonest first, and lines that have ended, latest first. */
  upcoming: ReadonlyArray<BudgetEntry>;
  ended: ReadonlyArray<BudgetEntry>;
  /** This month. */
  month: BudgetMonth;
}

const monthRows = ({ month, changes, leftOver }: BudgetMonthChange): Array<DataListItem> => [
  ...changes.map((change) => ({
    id: `${month}-${change.id}`,
    label: change.name,
    valueDisplay: budgetChangeText(change),
  })),
  ...(leftOver === null
    ? []
    : [
        {
          id: `${month}-left-over`,
          label: leftOver < 0 ? DATED_LINES.short : DATED_LINES.leftOver,
          total: true,
          value: Math.abs(leftOver),
          valueProps: { fractionDigits: 0 as const },
        },
      ]),
];

const lineRow =
  (month: BudgetMonth) =>
  (entry: BudgetEntry): DataListItem => ({
    id: entry.id,
    label: entry.name,
    // Its amounts are in "What changes next"; here only when it starts or ended.
    secondary: budgetDatesText({ ...entry, amountChanges: [] }, month),
    value: entry.notSet ? null : budgetEntryShownMonthly(entry),
    valueProps: { fractionDigits: 0, size: "sm" },
  });

/**
 * What the month leaves out of the budget (budget lines with dates, 22 Dec 2026): what changes
 * over the next 12 months with what is left over then, the entries yet to start, and those that
 * have ended. Facts from the person's own dates, never a forecast. Nothing shows without dates.
 */
export const DatedBudgetLines: FC<DatedBudgetLinesProps> = ({
  changes,
  upcoming,
  ended,
  month,
}) => {
  const slots = changesAhead();
  return (
    <>
      {changes.length > 0 ? (
        <PageSection
          description={DATED_LINES.changesDescription}
          domain="budget"
          icon={CalendarDays}
          id="budget-changes-ahead"
          title={DATED_LINES.changesTitle}
        >
          <Card grain="standard" padding="lg">
            <ul className={slots.list}>
              {changes.map((ahead) => (
                <li className={slots.month} key={ahead.month}>
                  <h3 className={slots.heading} id={`budget-changes-${ahead.month}`}>
                    {budgetMonthLabel(ahead.month)}
                  </h3>
                  <DataList
                    items={monthRows(ahead)}
                    labelledBy={`budget-changes-${ahead.month}`}
                    // Never cut short: the last row is what is left over that month.
                    limit={ahead.changes.length + 1}
                    noun={DATED_LINES.entry}
                  />
                </li>
              ))}
            </ul>
          </Card>
        </PageSection>
      ) : null}
      {upcoming.length > 0 ? (
        <CollapsibleSection
          description={DATED_LINES.upcomingDescription}
          domain="budget"
          icon={CalendarDays}
          id="budget-upcoming"
          persistKey="budget.upcoming"
          summary={entryCount(upcoming.length)}
          title={DATED_LINES.upcomingTitle}
        >
          <Card grain="standard" padding="lg">
            <DataList
              items={upcoming.map(lineRow(month))}
              label={DATED_LINES.upcomingTitle}
              noun={DATED_LINES.entry}
            />
          </Card>
        </CollapsibleSection>
      ) : null}
      {ended.length > 0 ? (
        <CollapsibleSection
          description={DATED_LINES.endedDescription}
          domain="budget"
          icon={CalendarDays}
          id="budget-ended"
          persistKey="budget.ended"
          summary={entryCount(ended.length)}
          title={DATED_LINES.endedTitle}
        >
          <Card grain="standard" padding="lg">
            <DataList
              items={ended.map(lineRow(month))}
              label={DATED_LINES.endedTitle}
              noun={DATED_LINES.entry}
            />
          </Card>
        </CollapsibleSection>
      ) : null}
    </>
  );
};
