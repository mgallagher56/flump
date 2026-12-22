import {
  budgetChangeText,
  budgetDatesText,
  budgetMonthLabel,
  DATED_LINES,
  entryCount,
} from "@flump/copy/budget";
import { budgetEntryShownMonthly } from "@flump/finance-engine/budget";
import type { BudgetLineDates, BudgetMonth, BudgetMonthChange } from "@flump/finance-engine/budget";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { DataList } from "../DataList/DataList";
import { formatWholePounds } from "../Money/Money";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { createStyles } from "./DatedBudgetLines.styles";

/** A line the month leaves out, as the engine's page lists it. */
type DatedLine = BudgetLineDates &
  Parameters<typeof budgetEntryShownMonthly>[0] & { id: string; name: string; notSet?: boolean };

export interface DatedBudgetLinesProps {
  /** The next 12 months in which a line starts, ends or changes (the page's `changesAhead`). */
  changes: ReadonlyArray<BudgetMonthChange>;
  /** Lines yet to start, soonest first, and lines that have ended, latest first. */
  upcoming: ReadonlyArray<DatedLine>;
  ended: ReadonlyArray<DatedLine>;
  /** This month. */
  month: BudgetMonth;
  /** Defaults to "budget-dated". */
  testID?: string;
}

const TILE = { name: "calendar-check", tone: "rose" } as const;

/**
 * What the month leaves out of the budget (budget lines with dates, 22 Dec 2026), as web's
 * `DatedBudgetLines`: what changes over the next 12 months with what is left over then, the entries
 * yet to start, and those that have ended. Facts from the person's own dates, never a forecast.
 * Nothing shows without dates.
 */
export function DatedBudgetLines({
  changes,
  upcoming,
  ended,
  month,
  testID = "budget-dated",
}: DatedBudgetLinesProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const lineRows = (lines: ReadonlyArray<DatedLine>) =>
    lines.map((line) => ({
      id: line.id,
      label: line.name,
      figure: formatWholePounds(line.notSet ? null : budgetEntryShownMonthly(line)),
      // Its amounts are in "What changes next"; here only when it starts or ended.
      note: budgetDatesText({ ...line, amountChanges: [] }, month),
    }));
  return (
    <>
      {changes.length > 0 ? (
        <View style={styles.section} testID={`${testID}-changes`}>
          <SectionHeader
            title={DATED_LINES.changesTitle}
            description={DATED_LINES.changesDescription}
            tile={TILE}
            testID={`${testID}-changes-header`}
          />
          {changes.map((ahead) => (
            <DataList
              key={ahead.month}
              caption={budgetMonthLabel(ahead.month)}
              captionHeading
              rows={[
                ...ahead.changes.map((change) => ({
                  id: change.id,
                  label: change.name,
                  note: budgetChangeText(change),
                })),
                ...(ahead.leftOver === null
                  ? []
                  : [
                      {
                        id: "left-over",
                        label: ahead.leftOver < 0 ? DATED_LINES.short : DATED_LINES.leftOver,
                        figure: formatWholePounds(Math.abs(ahead.leftOver)),
                        total: true,
                      },
                    ]),
              ]}
              testID={`${testID}-${ahead.month}`}
            />
          ))}
        </View>
      ) : null}
      {upcoming.length > 0 ? (
        <CollapsibleSection
          title={DATED_LINES.upcomingTitle}
          description={DATED_LINES.upcomingDescription}
          summary={entryCount(upcoming.length)}
          tile={TILE}
          persistKey="budget.upcoming"
          testID={`${testID}-upcoming`}
        >
          <DataList rows={lineRows(upcoming)} testID={`${testID}-upcoming-list`} />
        </CollapsibleSection>
      ) : null}
      {ended.length > 0 ? (
        <CollapsibleSection
          title={DATED_LINES.endedTitle}
          description={DATED_LINES.endedDescription}
          summary={entryCount(ended.length)}
          tile={TILE}
          persistKey="budget.ended"
          testID={`${testID}-ended`}
        >
          <DataList rows={lineRows(ended)} testID={`${testID}-ended-list`} />
        </CollapsibleSection>
      ) : null}
    </>
  );
}
