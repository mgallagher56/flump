/**
 * Web's `HoursLog` (Pay page) for people paid by the hour: log a week or a month of hours, see the
 * average the pay figures use, and remove a stretch logged by mistake. Online only: offline the
 * form says it needs a connection, as the work log does.
 */
import type { CreatePayHoursRequest, PayHoursListResponse } from "@flump/api-contract";
import {
  HOURS_KIND_OPTIONS,
  HOURS_LOG,
  hoursLogSummary,
  hoursOverProblem,
  loggedHours,
  removeHoursLabel,
  removeHoursTitle,
} from "@flump/copy/pay";
import {
  daysInPeriod,
  finishedMonthStarts,
  formatHoursStretch,
  formatMonthStart,
  hoursStretch,
  stretchHasEnded,
} from "@flump/finance-engine/pay";
import type { HoursStretchKind } from "@flump/finance-engine/pay";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { Toast } from "../Toast/Toast";
import { createStyles } from "./HoursLog.styles";

type PayHoursList = ReturnType<typeof PayHoursListResponse.parse>;

/** Months offered in the month picker: the 12 newest that have ended, as web. */
const MONTHS_OFFERED = 12;

export interface HoursLogProps {
  /** Null while loading. */
  list: PayHoursList | null;
  loadError: string | null;
  usualHoursAWeek: number | null;
  /** Today in London, an ISO date: only stretches that have ended by then can be logged. */
  today: string;
  offline?: boolean;
  onAdd: (input: CreatePayHoursRequest) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  /** Defaults to "hours-log". */
  testID?: string;
}

export function HoursLog({
  list,
  loadError,
  usualHoursAWeek,
  today,
  offline = false,
  onAdd,
  onRemove,
  testID = "hours-log",
}: HoursLogProps) {
  const styles = createStyles(useTheme());
  const stacked = useLargeText();
  const months = finishedMonthStarts(today, MONTHS_OFFERED);
  const [kind, setKind] = useState<HoursStretchKind>("week");
  const [weekStart, setWeekStart] = useState("");
  const [monthStart, setMonthStart] = useState(months[0] ?? "");
  const [hours, setHours] = useState<number | null>(null);
  const [tried, setTried] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // Bumped after a save, so the boxes empty for the next stretch.
  const [round, setRound] = useState(0);
  // What the last save or remove did, said once it went through (as "Paid off by"'s "Month
  // saved."): without it the form only empties. Counted, so the same words twice are read again.
  const [toast, setToast] = useState<{ message: string; count: number } | null>(null);
  const say = (message: string) => setToast((t) => ({ message, count: (t?.count ?? 0) + 1 }));

  const day = kind === "week" ? weekStart : monthStart;
  const stretch = day ? hoursStretch(kind, day) : null;
  // Most hours a stretch holds: 24 for each of its days.
  const maxHours = stretch ? 24 * daysInPeriod(stretch.periodStart, stretch.periodEnd) : 0;
  const ended = stretch !== null && stretchHasEnded(stretch, today);
  const dayError = !tried
    ? undefined
    : !stretch
      ? HOURS_LOG.dayProblem
      : ended
        ? undefined
        : HOURS_LOG.weekNotEnded;
  const hoursError = !tried
    ? undefined
    : hours === null
      ? HOURS_LOG.hoursProblem
      : stretch && hours > maxHours
        ? hoursOverProblem(maxHours)
        : undefined;

  const submit = async () => {
    setTried(true);
    setFormError(null);
    setToast(null);
    if (offline || !stretch || !ended || hours === null || hours > maxHours) {
      return;
    }
    setSaving(true);
    try {
      await onAdd({ ...stretch, hours });
      setHours(null);
      setWeekStart("");
      setTried(false);
      setRound((n) => n + 1);
      say(HOURS_LOG.logged);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : HOURS_LOG.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setRemoving(id);
    setFormError(null);
    setToast(null);
    try {
      await onRemove(id);
      say(HOURS_LOG.removed);
    } catch {
      setFormError(HOURS_LOG.removeFailed);
    } finally {
      setRemoving(null);
    }
  };

  const entries = list?.entries ?? [];

  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader title={HOURS_LOG.title} description={HOURS_LOG.description} />
      {loadError ? (
        <InlineAlert haptic={false} message={loadError} testID={`${testID}-load-error`} />
      ) : (
        <Text tabular testID={`${testID}-summary`}>
          {hoursLogSummary(list?.loggedHoursAWeek ?? null, usualHoursAWeek)}
        </Text>
      )}
      {offline ? (
        <InlineAlert tone="info" message={HOURS_LOG.needsConnection} testID={`${testID}-offline`} />
      ) : null}
      <OptionList
        label={HOURS_LOG.kindLabel}
        options={HOURS_KIND_OPTIONS}
        value={kind}
        onChange={(next) => setKind(next)}
        testID={`${testID}-kind`}
      />
      {kind === "week" ? (
        <FormField label={HOURS_LOG.firstDay} error={dayError}>
          <DateField
            key={`day-${round}`}
            label={HOURS_LOG.firstDay}
            value={weekStart}
            clearable={false}
            onValueChange={({ iso }) => setWeekStart(iso ?? "")}
            testID={`${testID}-day`}
          />
        </FormField>
      ) : (
        <FormField label={HOURS_LOG.month}>
          <SelectField
            label={HOURS_LOG.month}
            options={months.map((start) => ({ value: start, label: formatMonthStart(start) }))}
            value={monthStart}
            onChange={setMonthStart}
            testID={`${testID}-month`}
          />
        </FormField>
      )}
      <FormField label={HOURS_LOG.hoursWorked} error={hoursError}>
        <PercentInput
          key={`hours-${round}`}
          value={hours}
          suffix="hours"
          onValueChange={(value) => setHours(value)}
          accessibilityLabel={HOURS_LOG.hoursWorked}
          testID={`${testID}-hours`}
        />
      </FormField>
      {formError ? <InlineAlert message={formError} testID={`${testID}-error`} /> : null}
      <Button
        label={HOURS_LOG.add}
        icon="plus"
        pending={saving}
        disabled={offline}
        onPress={() => void submit()}
        testID={`${testID}-add`}
      />
      {toast ? (
        <Toast key={toast.count} message={toast.message} testID={`${testID}-toast`} />
      ) : null}
      {entries.length > 0 ? (
        <CollapsibleDrawer
          label={HOURS_LOG.show}
          openLabel={HOURS_LOG.show.replace(/^Show/, "Hide")}
          testID={`${testID}-list`}
        >
          {entries.map((entry, index) => {
            const name = formatHoursStretch(entry.periodStart, entry.periodEnd);
            return (
              <View
                key={entry.id}
                style={[
                  styles.row,
                  stacked ? styles.rowStacked : null,
                  index > 0 ? styles.divided : null,
                ]}
                testID={`${testID}-entry-${entry.id}`}
              >
                <View style={styles.rowText}>
                  <Text>{name}</Text>
                  <Text tabular color="secondary">
                    {loggedHours(entry.hours)}
                  </Text>
                </View>
                <Button
                  label={HOURS_LOG.remove}
                  accessibilityLabel={removeHoursLabel(name)}
                  variant="dangerSubtle"
                  size="sm"
                  disabled={offline || removing !== null}
                  pending={removing === entry.id}
                  onPress={() => setRemoveTarget({ id: entry.id, name })}
                  testID={`${testID}-remove-${entry.id}`}
                />
              </View>
            );
          })}
        </CollapsibleDrawer>
      ) : null}
      {removeTarget ? (
        <ConfirmDialog
          visible
          title={removeHoursTitle(removeTarget.name)}
          message={HOURS_LOG.removeMessage}
          confirmLabel={HOURS_LOG.removeConfirm}
          onConfirm={() => {
            const { id } = removeTarget;
            setRemoveTarget(null);
            void remove(id);
          }}
          onCancel={() => setRemoveTarget(null)}
        />
      ) : null}
    </View>
  );
}
