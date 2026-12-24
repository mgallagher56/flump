import { WORK_LOG_LIST } from "@flump/copy/invoicing";
import { WORK_LOG_ALL_CLIENTS, WORK_LOG_NO_CLIENT } from "@flump/finance-engine/invoicing";
import type { WorkLogClientChoices, WorkLogNarrowing } from "@flump/finance-engine/invoicing";
import { Children, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";
import { createStyles } from "./WorkLogFilters.styles";

export interface WorkLogFiltersProps {
  value: Required<WorkLogNarrowing>;
  choices: WorkLogClientChoices;
  onChange: (next: WorkLogNarrowing) => void;
  children?: ReactNode;
  testID?: string;
}

export function WorkLogFilters({
  value,
  choices,
  onChange,
  children,
  testID = "work-log-filters",
}: WorkLogFiltersProps) {
  const theme = useTheme();
  const largeText = useLargeText();
  const styles = useMemo(() => createStyles(theme, largeText), [theme, largeText]);
  const clients = useMemo(
    () => [
      { value: WORK_LOG_ALL_CLIENTS, label: WORK_LOG_LIST.allClients },
      ...choices.clients.map((name) => ({ value: name, label: name })),
      ...(choices.hasNoClient
        ? [{ value: WORK_LOG_NO_CLIENT, label: WORK_LOG_LIST.noClientSet }]
        : []),
    ],
    [choices],
  );
  const { client, fromDate, toDate } = value;
  const [partTyped, setPartTyped] = useState({ from: false, to: false });
  const reversed = fromDate !== "" && toDate !== "" && fromDate > toDate;
  return (
    <View style={styles.base} testID={testID}>
      {Children.map(children, (field) => (
        <View style={styles.field}>{field}</View>
      ))}
      <View style={styles.client}>
        <FormField label={WORK_LOG_LIST.clientHeading}>
          <SelectField
            label={WORK_LOG_LIST.clientHeading}
            options={clients}
            value={client}
            onChange={(next) => onChange({ client: next })}
            testID={`${testID}-client`}
          />
        </FormField>
      </View>
      <View style={styles.field}>
        <FormField
          label={WORK_LOG_LIST.fromDate}
          hint={partTyped.from ? WORK_LOG_LIST.wholeDate : undefined}
        >
          <DateField
            label={WORK_LOG_LIST.fromDate}
            value={fromDate}
            clearable
            onValueChange={({ iso, blank }) => {
              setPartTyped((now) => ({ ...now, from: iso === null && !blank }));
              onChange({ fromDate: iso ?? "" });
            }}
            testID={`${testID}-from`}
          />
        </FormField>
      </View>
      <View style={styles.field}>
        <FormField
          label={WORK_LOG_LIST.toDate}
          hint={partTyped.to ? WORK_LOG_LIST.wholeDate : undefined}
          error={reversed ? WORK_LOG_LIST.reversedRange : undefined}
        >
          <DateField
            label={WORK_LOG_LIST.toDate}
            value={toDate}
            clearable
            onValueChange={({ iso, blank }) => {
              setPartTyped((now) => ({ ...now, to: iso === null && !blank }));
              onChange({ toDate: iso ?? "" });
            }}
            testID={`${testID}-to`}
          />
        </FormField>
      </View>
    </View>
  );
}
