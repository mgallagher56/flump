import {
  DATE_REMINDER_LEAD_LABEL,
  DATE_REMINDER_WORDS,
  dateReminderLine,
  SELF_ASSESSMENT_DATES_HINT,
} from "@flump/copy/dateReminders";
import {
  DATE_REMINDER_LEADS,
  dateReminderDay,
  MAX_DATES_PER_KIND,
} from "@flump/finance-engine/date-reminders";
import type {
  DateReminderKind,
  DateReminderLead,
  ReminderDate,
} from "@flump/finance-engine/date-reminders";
import { useMemo } from "react";
import { View } from "react-native";
import { dateReminderMoment } from "../../device/dateReminders";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./DateReminderRow.styles";

export interface DateReminderRowProps {
  kind: DateReminderKind;
  /** How long before, or null while this kind is off. */
  lead: DateReminderLead | null;
  dates: ReadonlyArray<ReminderDate> | null;
  now: Date;
  /** Saving: announced as busy and presses are ignored. */
  busy?: boolean;
  onToggle: (on: boolean) => void;
  onLead: (lead: DateReminderLead) => void;
}

const LEAD_OPTIONS = DATE_REMINDER_LEADS.map((value) => ({
  value,
  label: DATE_REMINDER_LEAD_LABEL[value],
}));

/**
 * One kind of date on Preferences' Date reminders: its switch, and once on, how long before and each
 * date ahead with the day its reminder comes. A date whose reminder day has gone by says so, so a
 * switch that is on never promises a reminder that will not come.
 */
export function DateReminderRow({
  kind,
  lead,
  dates,
  now,
  busy = false,
  onToggle,
  onLead,
}: DateReminderRowProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const words = DATE_REMINDER_WORDS[kind];
  const testID = `settings-date-reminder-${kind}`;
  return (
    <View style={styles.base}>
      <Switch
        label={words.label}
        hint={kind === "selfAssessment" ? SELF_ASSESSMENT_DATES_HINT : undefined}
        value={lead !== null}
        busy={busy}
        testID={testID}
        onValueChange={onToggle}
      />
      {lead !== null && dates !== null ? (
        <>
          {dates.length > 0 ? (
            <FormField label={words.leadLabel}>
              <SelectField
                label={words.leadLabel}
                options={LEAD_OPTIONS}
                value={lead}
                busy={busy}
                testID={`${testID}-lead`}
                onChange={onLead}
              />
            </FormField>
          ) : null}
          {dates.length > 0 ? (
            dates.slice(0, MAX_DATES_PER_KIND).map((date) => (
              <Text key={date.date} textStyle="body.sm" color="secondary" tabular>
                {dateReminderLine(
                  date,
                  dateReminderDay(date.date, lead),
                  dateReminderMoment(date.date, lead).getTime() > now.getTime(),
                )}
              </Text>
            ))
          ) : (
            <Text textStyle="body.sm" color="secondary" testID={`${testID}-none`}>
              {words.none}
            </Text>
          )}
        </>
      ) : null}
    </View>
  );
}
