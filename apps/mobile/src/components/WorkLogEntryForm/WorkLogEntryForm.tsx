import {
  buildCreateWorkLogRequest,
  buildUpdateWorkLogRequest,
  hasFieldErrors,
  invoicingMoneyFractionDigits,
  parseMoneyText,
  previewWorkLogAmount,
  validateWorkLogFields,
} from "@flump/finance-engine/invoicing";
import type {
  CreateWorkLogPayload,
  UpdateWorkLogPayload,
  WorkLogFieldErrors,
} from "@flump/finance-engine/invoicing";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { FIX_FIELDS } from "../../copy/accountForms";
import { defaultRateHint, lineAmountLabel, WORK_LOG_FORM } from "../../copy/invoicing";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { formatPounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./WorkLogEntryForm.styles";

interface WorkLogEntryDraft {
  date?: string;
  description: string;
  clientName?: string;
  /** The saved extra detail, on add and edit. */
  notes?: string;
  hoursText: string;
  hourlyRateText: string;
}

export interface WorkLogEntryFormProps {
  mode: "add" | "edit";
  initial: WorkLogEntryDraft;
  /** Saved default hourly rate from invoicing settings (shown in hint on add mode). */
  defaultHourlyRate?: number | null;
  saving?: boolean;
  error?: string | null;
  offline?: boolean;
  /**
   * Offline, but the entry is kept on the phone and sent on reconnect (11 December 2026): Save
   * works, and one line says so.
   */
  savesLater?: boolean;
  onSaveAdd?: (payload: CreateWorkLogPayload) => void;
  onSaveEdit?: (payload: UpdateWorkLogPayload) => void;
  onTry?: () => void;
  onInvalid?: () => void;
  onCancel: () => void;
  /** Defaults to "work-log-entry-form". */
  testID?: string;
}

/**
 * Add or edit one work log entry in a native sheet (E12 S23 PR B2).
 *
 * Add takes date, description, optional client, hours and hourly rate, showing the live line
 * amount and "Income source: Self-employed". Edit takes description, hours and hourly rate only
 * (ruling correction 8). Both take the optional extra detail (16 December 2026). All validation and request payloads come from `@flump/finance-engine/invoicing`.
 */
export function WorkLogEntryForm({
  mode,
  initial,
  defaultHourlyRate = null,
  saving = false,
  error = null,
  offline = false,
  savesLater = false,
  onSaveAdd,
  onSaveEdit,
  onTry,
  onInvalid,
  onCancel,
  testID = "work-log-entry-form",
}: WorkLogEntryFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [dateIso, setDateIso] = useState<string | null>(initial.date || null);
  const [description, setDescription] = useState(initial.description);
  const [clientName, setClientName] = useState(initial.clientName ?? "");
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [hoursText, setHoursText] = useState(initial.hoursText);
  const [rateValue, setRateValue] = useState<number | null>(() =>
    parseMoneyText(initial.hourlyRateText),
  );
  const [rateText, setRateText] = useState(initial.hourlyRateText);
  const [fieldErrors, setFieldErrors] = useState<WorkLogFieldErrors>({});
  const [dateError, setDateError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  const liveAmount = useMemo(
    () => previewWorkLogAmount(hoursText, rateText),
    [hoursText, rateText],
  );
  const liveAmountText = useMemo(() => {
    if (liveAmount === null) {
      return lineAmountLabel(null);
    }
    return lineAmountLabel(formatPounds(liveAmount, invoicingMoneyFractionDigits(liveAmount)));
  }, [liveAmount]);

  const defaultRateText = useMemo(() => {
    if (defaultHourlyRate === null || defaultHourlyRate === undefined) {
      return defaultRateHint(null);
    }
    return defaultRateHint(
      formatPounds(defaultHourlyRate, invoicingMoneyFractionDigits(defaultHourlyRate)),
    );
  }, [defaultHourlyRate]);

  const clearFieldError = (field: keyof WorkLogFieldErrors) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const submit = () => {
    if (offline || saving) {
      return;
    }
    onTry?.();
    setTried(true);

    if (mode === "add") {
      const nextDateError = dateIso === null ? WORK_LOG_FORM.dateInvalid : null;
      const form = {
        date: dateIso ?? "",
        description,
        hoursText,
        hourlyRateText: rateText,
        clientName,
        notes,
      };
      const errors = validateWorkLogFields(form);
      if (nextDateError !== null || hasFieldErrors(errors)) {
        setDateError(nextDateError);
        setFieldErrors(errors);
        onInvalid?.();
        return;
      }
      const payload = buildCreateWorkLogRequest(form);
      if (!payload) {
        onInvalid?.();
        return;
      }
      setDateError(null);
      setFieldErrors({});
      onSaveAdd?.(payload);
      return;
    }

    const form = { description, hoursText, hourlyRateText: rateText, notes };
    const errors = validateWorkLogFields(form);
    if (hasFieldErrors(errors)) {
      setFieldErrors(errors);
      onInvalid?.();
      return;
    }
    const payload = buildUpdateWorkLogRequest(form);
    if (!payload) {
      onInvalid?.();
      return;
    }
    setFieldErrors({});
    onSaveEdit?.(payload);
  };

  const hasAnyError = dateError !== null || hasFieldErrors(fieldErrors);

  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.summary}>
        <Text accessibilityRole="header" textStyle="heading.md">
          {mode === "edit" ? WORK_LOG_FORM.editTitle : WORK_LOG_FORM.title}
        </Text>
        <Text color="secondary">{WORK_LOG_FORM.subtitle}</Text>
      </View>

      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-later`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && hasAnyError ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}

      <Text textStyle="label.md" tabular testID={`${testID}-live-amount`}>
        {liveAmountText}
      </Text>

      {mode === "add" ? (
        <FormField label={WORK_LOG_FORM.dateLabel} error={dateError}>
          <DateField
            label={WORK_LOG_FORM.dateLabel}
            value={initial.date ?? ""}
            clearable={false}
            onValueChange={({ iso }) => {
              setDateIso(iso);
              if (dateError !== null) {
                setDateError(null);
              }
            }}
            testID={`${testID}-date`}
          />
        </FormField>
      ) : null}

      <FormField
        label={WORK_LOG_FORM.descriptionLabel}
        hint={mode === "add" ? WORK_LOG_FORM.descriptionHint : undefined}
        error={fieldErrors.description}
      >
        <TextField
          value={description}
          onChangeText={(text) => {
            setDescription(text);
            clearFieldError("description");
          }}
          accessibilityLabel={WORK_LOG_FORM.descriptionLabel}
          autoComplete="off"
          testID={`${testID}-description`}
        />
      </FormField>

      {mode === "add" ? (
        <FormField
          label={WORK_LOG_FORM.clientLabel}
          hint={WORK_LOG_FORM.clientHint}
          error={fieldErrors.clientName}
        >
          <TextField
            value={clientName}
            onChangeText={(text) => {
              setClientName(text);
              clearFieldError("clientName");
            }}
            accessibilityLabel={WORK_LOG_FORM.clientLabel}
            autoComplete="off"
            testID={`${testID}-client`}
          />
        </FormField>
      ) : null}

      {/* Multiline has no return key to close the keyboard: kept above the last fields so Save stays in reach. */}
      <FormField
        label={WORK_LOG_FORM.notesLabel}
        hint={WORK_LOG_FORM.notesHint}
        error={fieldErrors.notes}
      >
        <TextField
          value={notes}
          onChangeText={(text) => {
            setNotes(text);
            clearFieldError("notes");
          }}
          accessibilityLabel={WORK_LOG_FORM.notesLabel}
          autoComplete="off"
          multiline
          testID={`${testID}-notes`}
        />
      </FormField>

      <FormField label={WORK_LOG_FORM.hoursLabel} error={fieldErrors.hours}>
        <TextField
          value={hoursText}
          onChangeText={(text) => {
            setHoursText(text);
            clearFieldError("hours");
          }}
          accessibilityLabel={WORK_LOG_FORM.hoursLabel}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoComplete="off"
          testID={`${testID}-hours`}
        />
      </FormField>

      <FormField
        label={WORK_LOG_FORM.rateLabel}
        hint={mode === "add" ? defaultRateText : undefined}
        error={fieldErrors.rate}
      >
        <CurrencyInput
          value={rateValue}
          onValueChange={(parsed, text) => {
            setRateValue(parsed);
            // Keep formatted numbers clean for engine validators while preserving invalid typed text.
            setRateText(parsed !== null ? String(parsed) : text);
            clearFieldError("rate");
          }}
          accessibilityLabel={WORK_LOG_FORM.rateLabel}
          testID={`${testID}-rate`}
        />
      </FormField>

      {mode === "add" ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-income-source`}>
          {WORK_LOG_FORM.incomeSource}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Button
          label={mode === "edit" ? WORK_LOG_FORM.saveEdit : WORK_LOG_FORM.addSubmit}
          pending={saving}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        <Button
          label={WORK_LOG_FORM.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
