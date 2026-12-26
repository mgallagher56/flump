import {
  DRAFT_INVOICE_FORM,
  hoursText,
  META_SEPARATOR,
  selectAllShownLabel,
  selectedEntriesLabel,
  selectionFullLine,
  showAllWorkLogEntries,
  WORK_LOG_LIST,
} from "@flump/copy/invoicing";
import {
  formatWorkLogHours,
  invoicingMoneyFractionDigits,
  isWorkLogSelectionFull,
  MAX_INVOICE_ENTRIES,
  previewDraftInvoiceTotals,
  splitWorkLogEntries,
  toggleAllShownWorkLogSelection,
  toggleWorkLogSelection,
  workLogShownSelection,
} from "@flump/finance-engine/invoicing";
import type {
  InvoicingPageWorkLogEntry,
  WorkLogClientChoices,
  WorkLogNarrowing,
} from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { formatPounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { WorkLogFilters } from "../WorkLogFilters/WorkLogFilters";
import { createStyles } from "./InvoiceWorkPicker.styles";

export interface InvoiceWorkPickerProps {
  shown: ReadonlyArray<InvoicingPageWorkLogEntry>;
  selected: ReadonlyArray<InvoicingPageWorkLogEntry>;
  onSelect: (ids: Array<string>) => void;
  filters: Required<WorkLogNarrowing>;
  choices: WorkLogClientChoices;
  onFiltersChange: (next: WorkLogNarrowing) => void;
  missing?: boolean;
  testID?: string;
}

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

export function InvoiceWorkPicker({
  shown,
  selected,
  onSelect,
  filters,
  choices,
  onFiltersChange,
  missing = false,
  testID = "invoice-work-picker",
}: InvoiceWorkPickerProps) {
  const theme = useTheme();
  const largeText = useLargeText();
  const styles = useMemo(() => createStyles(theme, largeText), [theme, largeText]);
  const shownIds = useMemo(() => shown.map((entry) => entry.id), [shown]);
  const selectedIds = useMemo(() => selected.map((entry) => entry.id), [selected]);
  const split = useMemo(() => splitWorkLogEntries(shown), [shown]);
  const full = isWorkLogSelectionFull(selectedIds.length);
  const hours = formatWorkLogHours(previewDraftInvoiceTotals(selected, "").totalHours);

  const rows = (entries: ReadonlyArray<InvoicingPageWorkLogEntry>, offset: number) =>
    entries.map((entry, index) => {
      const checked = selectedIds.includes(entry.id);
      const amount = formatPounds(entry.amount, invoicingMoneyFractionDigits(entry.amount));
      return (
        <View key={entry.id} style={[styles.row, index + offset > 0 ? styles.divided : null]}>
          <View key={largeText ? "stacked" : "beside"} style={styles.words}>
            <TickBox
              label={entry.description}
              accessibilityLabel={`${entry.description}, ${amount}`}
              hint={[
                formatDate(entry.date, { placeholder: entry.date }),
                entry.clientName?.trim() || WORK_LOG_LIST.noClientSet,
                hoursText(formatWorkLogHours(entry.hoursWorked)),
              ].join(META_SEPARATOR)}
              checked={checked}
              disabled={full && !checked}
              testID={`${testID}-entry-${entry.id}`}
              onChange={() => onSelect(toggleWorkLogSelection(selectedIds, entry.id))}
            />
          </View>
          <Text textStyle="label.md" tabular style={styles.figure} {...HIDDEN}>
            {amount}
          </Text>
        </View>
      );
    });

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {DRAFT_INVOICE_FORM.workToBill}
      </Text>
      {missing && selected.length === 0 ? (
        <InlineAlert message={DRAFT_INVOICE_FORM.pickEntry} testID={`${testID}-missing`} />
      ) : null}
      <WorkLogFilters
        value={filters}
        choices={choices}
        onChange={onFiltersChange}
        testID={`${testID}-filters`}
      />
      <View style={styles.panel}>
        <View style={styles.header}>
          <View
            key={largeText ? "stacked" : "beside"}
            style={styles.allWords}
            testID={`${testID}-all-words`}
          >
            <TickBox
              label={selectAllShownLabel(shownIds.length)}
              checked={workLogShownSelection(selectedIds, shownIds) === "all"}
              disabled={shownIds.length === 0}
              testID={`${testID}-all`}
              onChange={() => onSelect(toggleAllShownWorkLogSelection(selectedIds, shownIds))}
            />
          </View>
          <Text
            textStyle="body.sm"
            color="secondary"
            tabular
            accessibilityLiveRegion="polite"
            style={styles.count}
            testID={`${testID}-count`}
          >
            {selectedEntriesLabel(selectedIds.length, hours)}
          </Text>
        </View>
        {shown.length === 0 ? (
          <Text color="secondary" style={styles.line} testID={`${testID}-empty`}>
            {DRAFT_INVOICE_FORM.noneMatch}
          </Text>
        ) : (
          <View accessibilityLabel={DRAFT_INVOICE_FORM.entriesLabel}>
            {rows(split.visible, 0)}
            {split.hasOverflow ? (
              <CollapsibleDrawer
                inset
                label={showAllWorkLogEntries(split.totalCount)}
                openLabel={showAllWorkLogEntries(split.totalCount)}
                testID={`${testID}-more`}
              >
                {rows(split.overflow, split.visible.length)}
              </CollapsibleDrawer>
            ) : null}
          </View>
        )}
      </View>
      {full ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-full`}>
          {selectionFullLine(MAX_INVOICE_ENTRIES)}
        </Text>
      ) : null}
    </View>
  );
}
