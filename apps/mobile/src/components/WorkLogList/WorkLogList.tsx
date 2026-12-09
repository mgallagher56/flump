import {
  filterWorkLogEntries,
  formatWorkLogHours,
  invoicingMoneyFractionDigits,
  isWorkLogEntryLocked,
  splitWorkLogEntries,
} from "@flump/finance-engine/invoicing";
import type {
  InvoicingPageWorkLogEntry,
  WorkLogBilledFilter,
} from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { useMemo } from "react";
import { View } from "react-native";
import {
  hoursText,
  showAllWorkLogEntries,
  WORK_LOG_FILTER_OPTIONS,
  WORK_LOG_LIST,
} from "../../copy/invoicing";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { FormField } from "../FormField/FormField";
import { formatPounds } from "../Money/Money";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SelectField } from "../SelectField/SelectField";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./WorkLogList.styles";

export interface WorkLogListProps<T extends InvoicingPageWorkLogEntry = InvoicingPageWorkLogEntry> {
  entries: ReadonlyArray<T>;
  billedFilter: WorkLogBilledFilter;
  onBilledFilterChange: (filter: WorkLogBilledFilter) => void;
  searchText: string;
  onSearchTextChange: (text: string) => void;
  /** Offline hides Edit and Delete controls while keeping rows readable. */
  offline?: boolean;
  onEdit: (entry: T) => void;
  onDelete: (entry: T) => void;
  /** Defaults to "work-log-list". */
  testID?: string;
}

const FILTER_OPTIONS: ReadonlyArray<{ value: WorkLogBilledFilter; label: string }> =
  WORK_LOG_FILTER_OPTIONS.map((o) => ({ value: o.value, label: o.label }));

function formatEntryDate(iso: string): string {
  return formatDate(iso, { placeholder: iso });
}

function formatMoneyAmount(value: number): string {
  return formatPounds(value, invoicingMoneyFractionDigits(value));
}

/**
 * Recorded work log entries (E12 S23 PR B2): billed filter, keyword search, first 8 rows with the
 * rest behind a closed CollapsibleDrawer, "Not set" for missing client names, formatted dates,
 * billed lock ("Locked on invoice" with no edit or delete), and no red token on resting rows.
 */
export function WorkLogList<T extends InvoicingPageWorkLogEntry = InvoicingPageWorkLogEntry>({
  entries,
  billedFilter,
  onBilledFilterChange,
  searchText,
  onSearchTextChange,
  offline = false,
  onEdit,
  onDelete,
  testID = "work-log-list",
}: WorkLogListProps<T>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const filtered = useMemo(
    () => filterWorkLogEntries(entries, billedFilter, searchText),
    [entries, billedFilter, searchText],
  );
  const split = useMemo(() => splitWorkLogEntries(filtered), [filtered]);

  const renderRows = (rows: ReadonlyArray<T>, offset: number) =>
    rows.map((entry, index) => {
      const billed = isWorkLogEntryLocked(entry);
      const client = entry.clientName ?? WORK_LOG_LIST.notSet;
      const hours = hoursText(formatWorkLogHours(entry.hoursWorked));
      const rate = formatMoneyAmount(entry.hourlyRate);
      const amount = formatMoneyAmount(entry.amount);
      const date = formatEntryDate(entry.date);

      return (
        <View
          key={entry.id}
          style={[styles.row, index + offset > 0 ? styles.divided : null]}
          testID={`${testID}-row-${entry.id}`}
        >
          <View style={styles.headerRow}>
            <Text textStyle="label.md" wholeWords style={styles.title}>
              {entry.description}
            </Text>
            <StatusBadge
              label={billed ? WORK_LOG_LIST.billed : WORK_LOG_LIST.unbilled}
              tone={billed ? "info" : "neutral"}
              testID={`${testID}-status-${entry.id}`}
            />
          </View>
          <View style={styles.meta}>
            <Text textStyle="body.sm" color="secondary" tabular>
              {`${WORK_LOG_LIST.dateHeading}: ${date}`}
            </Text>
            <Text textStyle="body.sm" color="secondary">
              {`${WORK_LOG_LIST.clientHeading}: ${client}`}
            </Text>
          </View>
          <View style={styles.figures}>
            <Text textStyle="body.sm" color="secondary" tabular style={styles.figure}>
              {`${hours} · ${rate}`}
            </Text>
            <Text
              textStyle="label.md"
              tabular
              style={styles.figure}
              testID={`${testID}-amount-${entry.id}`}
            >
              {amount}
            </Text>
          </View>
          {billed ? (
            <Text textStyle="body.sm" color="secondary" testID={`${testID}-locked-${entry.id}`}>
              {WORK_LOG_LIST.lockedOnInvoice}
            </Text>
          ) : offline ? null : (
            <View style={styles.actions}>
              <Button
                label={WORK_LOG_LIST.edit}
                accessibilityLabel={`${WORK_LOG_LIST.edit} ${entry.description}`}
                variant="secondary"
                size="sm"
                testID={`${testID}-edit-${entry.id}`}
                onPress={() => onEdit(entry)}
              />
              <Button
                label={WORK_LOG_LIST.delete}
                accessibilityLabel={`${WORK_LOG_LIST.delete} ${entry.description}`}
                variant="secondary"
                size="sm"
                testID={`${testID}-delete-${entry.id}`}
                onPress={() => onDelete(entry)}
              />
            </View>
          )}
        </View>
      );
    });

  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader title={WORK_LOG_LIST.title} testID={`${testID}-header`} />
      <View style={styles.filters}>
        <FormField label={WORK_LOG_LIST.filterLabel}>
          <SelectField
            label={WORK_LOG_LIST.filterLabel}
            options={FILTER_OPTIONS}
            value={billedFilter}
            onChange={onBilledFilterChange}
            testID={`${testID}-filter`}
          />
        </FormField>
        <FormField label={WORK_LOG_LIST.searchLabel} hint={WORK_LOG_LIST.searchHint}>
          <TextField
            value={searchText}
            onChangeText={onSearchTextChange}
            accessibilityLabel={WORK_LOG_LIST.searchLabel}
            autoComplete="off"
            testID={`${testID}-search`}
          />
        </FormField>
      </View>

      {split.totalCount === 0 ? (
        <Card variant="glass" testID={`${testID}-empty`}>
          <Text color="secondary">{WORK_LOG_LIST.empty}</Text>
        </Card>
      ) : (
        <Card variant="glass" padding="none" testID={`${testID}-card`}>
          {renderRows(split.visible, 0)}
          {split.hasOverflow ? (
            <CollapsibleDrawer
              label={showAllWorkLogEntries(split.totalCount)}
              openLabel={showAllWorkLogEntries(split.totalCount)}
              testID={`${testID}-more`}
            >
              {renderRows(split.overflow, split.visible.length)}
            </CollapsibleDrawer>
          ) : null}
        </Card>
      )}
    </View>
  );
}
