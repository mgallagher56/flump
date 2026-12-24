import {
  hoursText,
  deleteEntryLabel,
  editEntryLabel,
  showAllWorkLogEntries,
  WORK_LOG_FILTER_OPTIONS,
  WORK_LOG_LIST,
} from "@flump/copy/invoicing";
import {
  formatWorkLogHours,
  invoicingMoneyFractionDigits,
  isWorkLogEntryLocked,
  listWorkLogClients,
  splitWorkLogEntries,
  workLogClientFilterValue,
} from "@flump/finance-engine/invoicing";
import type {
  InvoicingPageWorkLogEntry,
  WorkLogBilledFilter,
} from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { Platform, View } from "react-native";
import { OFFLINE_EDITS, rowNotes } from "../../copy/offline";
import { filterWorkLog } from "../../features/invoicing/workLogFilters";
import type { WorkLogFilterValues } from "../../features/invoicing/workLogFilters";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { FormField } from "../FormField/FormField";
import { Icon } from "../Icon/Icon";
import { formatPounds } from "../Money/Money";
import { Pressable } from "../Pressable/Pressable";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SelectField } from "../SelectField/SelectField";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { WorkLogFilters } from "../WorkLogFilters/WorkLogFilters";
import { createStyles } from "./WorkLogList.styles";

export interface WorkLogListProps<T extends InvoicingPageWorkLogEntry = InvoicingPageWorkLogEntry> {
  entries: ReadonlyArray<T>;
  filters: WorkLogFilterValues;
  onFiltersChange: (next: Partial<WorkLogFilterValues>) => void;
  actions?: ReactNode;
  /** Offline with nothing kept on the phone: hides every control while keeping rows readable. */
  offline?: boolean;
  onEdit: (entry: T) => void;
  /** Left out where a delete cannot be made (offline, where it needs the connection). */
  onDelete?: (entry: T) => void;
  /**
   * Rows with a change kept on this phone and not sent yet (11 December 2026): each says so, and
   * offers no Delete until it is sent.
   */
  notSent?: ReadonlySet<string>;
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
 * Work log (E12 S23 PRs B2 and C): filters by billed state, words, client and dates, first 8 rows
 * with the rest behind a closed CollapsibleDrawer, "Not set" for missing client names, formatted
 * dates, billed lock ("Locked on invoice" with no edit or delete), and no red token on resting rows.
 */
export function WorkLogList<T extends InvoicingPageWorkLogEntry = InvoicingPageWorkLogEntry>({
  entries,
  filters,
  onFiltersChange,
  actions,
  offline = false,
  onEdit,
  onDelete,
  notSent,
  testID = "work-log-list",
}: WorkLogListProps<T>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const filtered = useMemo(() => filterWorkLog(entries, filters), [entries, filters]);
  const choices = useMemo(() => listWorkLogClients(entries), [entries]);
  const split = useMemo(() => splitWorkLogEntries(filtered), [filtered]);

  const renderRows = (rows: ReadonlyArray<T>, offset: number) =>
    rows.map((entry, index) => {
      const billed = isWorkLogEntryLocked(entry);
      const client = entry.clientName ?? WORK_LOG_LIST.notSet;
      const hours = hoursText(formatWorkLogHours(entry.hoursWorked));
      const rate = formatMoneyAmount(entry.hourlyRate);
      const amount = formatMoneyAmount(entry.amount);
      const date = formatEntryDate(entry.date);
      const waiting = notSent?.has(entry.id) === true;
      const status = billed ? WORK_LOG_LIST.billed : WORK_LOG_LIST.unbilled;
      // The row's words as one label, so "Not sent yet" is heard with the row it belongs to. The
      // "·" is sight only; a screen reader hears commas (as AccountRow).
      const spoken = [
        entry.description,
        status,
        entry.notes || null,
        `${WORK_LOG_LIST.dateHeading}: ${date}`,
        `${WORK_LOG_LIST.clientHeading}: ${client}`,
        rowNotes([hours, rate, amount])?.replaceAll(" · ", ", "),
        billed ? WORK_LOG_LIST.lockedOnInvoice : null,
        waiting ? OFFLINE_EDITS.notSent : null,
      ]
        .filter(Boolean)
        .join(", ");

      return (
        <View
          key={entry.id}
          style={[styles.row, index + offset > 0 ? styles.divided : null]}
          testID={`${testID}-row-${entry.id}`}
        >
          <View
            accessible
            accessibilityLabel={spoken}
            style={styles.details}
            testID={`${testID}-details-${entry.id}`}
          >
            <View style={styles.headerRow}>
              <Text textStyle="label.md" wholeWords style={styles.title}>
                {entry.description}
              </Text>
              <StatusBadge
                label={status}
                tone={billed ? "info" : "neutral"}
                testID={`${testID}-status-${entry.id}`}
              />
            </View>
            {entry.notes ? (
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-notes-${entry.id}`}>
                {entry.notes}
              </Text>
            ) : null}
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
            {waiting ? (
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-not-sent-${entry.id}`}>
                {OFFLINE_EDITS.notSent}
              </Text>
            ) : null}
            {billed ? (
              <Text textStyle="body.sm" color="secondary" testID={`${testID}-locked-${entry.id}`}>
                {WORK_LOG_LIST.lockedOnInvoice}
              </Text>
            ) : null}
          </View>
          {billed || offline ? null : (
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={editEntryLabel(entry.description)}
                android_ripple={{ color: theme.colors["surface.subtle"] }}
                style={({ pressed }) => [styles.iconAction, pressedStyle(pressed, Platform.OS)]}
                testID={`${testID}-edit-${entry.id}`}
                onPress={() => onEdit(entry)}
              >
                <Icon name="pencil" size="sm" color="primary" />
              </Pressable>
              {onDelete && !waiting ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={deleteEntryLabel(entry.description)}
                  android_ripple={{ color: theme.colors["surface.subtle"] }}
                  style={({ pressed }) => [styles.iconAction, pressedStyle(pressed, Platform.OS)]}
                  testID={`${testID}-delete-${entry.id}`}
                  onPress={() => onDelete(entry)}
                >
                  <Icon name="trash-2" size="sm" color="danger" />
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      );
    });

  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader title={WORK_LOG_LIST.title} testID={`${testID}-header`} />
      {actions ? <View style={styles.listActions}>{actions}</View> : null}
      {entries.length === 0 ? null : (
        <WorkLogFilters
          value={{
            client: workLogClientFilterValue(filters.client, choices),
            fromDate: filters.fromDate,
            toDate: filters.toDate,
          }}
          choices={choices}
          onChange={onFiltersChange}
          testID={`${testID}-filters`}
        >
          <FormField label={WORK_LOG_LIST.filterLabel}>
            <SelectField
              label={WORK_LOG_LIST.filterLabel}
              options={FILTER_OPTIONS}
              value={filters.billed}
              onChange={(billed) => onFiltersChange({ billed })}
              testID={`${testID}-filter`}
            />
          </FormField>
          <FormField label={WORK_LOG_LIST.searchLabel} hint={WORK_LOG_LIST.searchHint}>
            <TextField
              value={filters.searchText}
              onChangeText={(searchText) => onFiltersChange({ searchText })}
              accessibilityLabel={WORK_LOG_LIST.searchLabel}
              autoComplete="off"
              testID={`${testID}-search`}
            />
          </FormField>
        </WorkLogFilters>
      )}

      {split.totalCount === 0 ? (
        <Card variant="glass" testID={`${testID}-empty`}>
          <Text color="secondary">
            {entries.length === 0 ? WORK_LOG_LIST.nothingYet : WORK_LOG_LIST.empty}
          </Text>
        </Card>
      ) : (
        <Card variant="glass" padding="none" testID={`${testID}-card`}>
          {renderRows(split.visible, 0)}
          {split.hasOverflow ? (
            <CollapsibleDrawer
              inset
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
