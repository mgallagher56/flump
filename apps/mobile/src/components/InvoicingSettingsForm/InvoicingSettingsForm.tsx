import type {
  InvoicingSettingsFieldErrors,
  UpdateInvoicingSettingsFormInput,
  UpdateInvoicingSettingsPayload,
} from "@flump/finance-engine/invoicing";
import {
  buildUpdateInvoicingSettingsRequest,
  hasFieldErrors,
  validateInvoicingSettingsFields,
} from "@flump/finance-engine/invoicing";
import { useMemo, useState } from "react";
import type { TextInputProps } from "react-native";
import { View } from "react-native";
import { FIX_FIELDS } from "../../copy/accountForms";
import { INVOICING_SETTINGS_FORM, nextInvoiceFormatLine } from "../../copy/invoicing";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./InvoicingSettingsForm.styles";

/** The form's eight typed values, as the engine reads them. */
export type InvoicingSettingsFormValues = UpdateInvoicingSettingsFormInput;

/** The saved settings the form starts from. */
export interface InvoicingSettingsFormSaved {
  defaultHourlyRate: number | null;
  businessName: string | null;
  businessAddress: string | null;
  businessEmail: string | null;
  vatNumber: string | null;
  invoicePrefix: string;
  nextInvoiceSequence: number;
  defaultPaymentTermsDays: number;
}

/** The saved settings as typed text, as web's form starts (`InvoicingWorkspace.tsx`). */
export function settingsFormValues(saved: InvoicingSettingsFormSaved): InvoicingSettingsFormValues {
  return {
    defaultHourlyRateText: saved.defaultHourlyRate !== null ? String(saved.defaultHourlyRate) : "",
    businessName: saved.businessName ?? "",
    businessAddress: saved.businessAddress ?? "",
    businessEmail: saved.businessEmail ?? "",
    vatNumber: saved.vatNumber ?? "",
    invoicePrefix: saved.invoicePrefix,
    nextInvoiceSequenceText: String(saved.nextInvoiceSequence),
    defaultPaymentTermsDaysText: String(saved.defaultPaymentTermsDays),
  };
}

export interface InvoicingSettingsFormProps {
  /** What the fields hold: the saved settings, or what the person has typed since. */
  values: InvoicingSettingsFormValues;
  onChange: (values: InvoicingSettingsFormValues) => void;
  /** The saved next invoice number, formatted by the engine ("INV-0005"). */
  nextInvoiceNumber: string;
  saving?: boolean;
  /** The last save's outcome line (conflict, refusal, unknown outcome). */
  error?: string | null;
  /** No connection: the save is hidden and what was typed stays. */
  offline?: boolean;
  onSave: (payload: UpdateInvoicingSettingsPayload) => void;
  /** Called as a save is tried, before any check. */
  onTry?: () => void;
  /** Called when a field line stops the save. */
  onInvalid?: () => void;
  /** Defaults to "invoicing-settings-form". */
  testID?: string;
}

interface FieldSpec {
  key: keyof InvoicingSettingsFormValues;
  error: keyof InvoicingSettingsFieldErrors;
  label: string;
  id: string;
  keyboardType?: TextInputProps["keyboardType"];
  inputMode?: TextInputProps["inputMode"];
  autoComplete?: TextInputProps["autoComplete"];
}

/** Web's eight fields, in web's order. */
const FIELDS: ReadonlyArray<FieldSpec> = [
  {
    key: "defaultHourlyRateText",
    error: "defaultHourlyRate",
    label: INVOICING_SETTINGS_FORM.defaultHourlyRateLabel,
    id: "default-rate",
    keyboardType: "decimal-pad",
    inputMode: "decimal",
    autoComplete: "off",
  },
  {
    key: "businessName",
    error: "businessName",
    label: INVOICING_SETTINGS_FORM.businessNameLabel,
    id: "business-name",
    autoComplete: "organization",
  },
  {
    key: "businessEmail",
    error: "businessEmail",
    label: INVOICING_SETTINGS_FORM.businessEmailLabel,
    id: "business-email",
    keyboardType: "email-address",
    inputMode: "email",
    autoComplete: "email",
  },
  {
    key: "businessAddress",
    error: "businessAddress",
    label: INVOICING_SETTINGS_FORM.businessAddressLabel,
    id: "business-address",
    autoComplete: "street-address",
  },
  {
    key: "vatNumber",
    error: "vatNumber",
    label: INVOICING_SETTINGS_FORM.vatNumberLabel,
    id: "vat-number",
    autoComplete: "off",
  },
  {
    key: "invoicePrefix",
    error: "invoicePrefix",
    label: INVOICING_SETTINGS_FORM.invoicePrefixLabel,
    id: "invoice-prefix",
    autoComplete: "off",
  },
  {
    key: "nextInvoiceSequenceText",
    error: "nextInvoiceSequence",
    label: INVOICING_SETTINGS_FORM.nextInvoiceSequenceLabel,
    id: "next-sequence",
    keyboardType: "number-pad",
    inputMode: "numeric",
    autoComplete: "off",
  },
  {
    key: "defaultPaymentTermsDaysText",
    error: "defaultPaymentTermsDays",
    label: INVOICING_SETTINGS_FORM.defaultPaymentTermsDaysLabel,
    id: "payment-terms",
    keyboardType: "number-pad",
    inputMode: "numeric",
    autoComplete: "off",
  },
];

/**
 * The Invoicing settings section (E12 S23 PR D): web's eight fields, the "Next invoice will be
 * formatted as" line with the saved number, and "Save invoicing settings". Checks and the request
 * body come from `@flump/finance-engine/invoicing`: a value the contract would refuse shows its
 * field line, read with the field's name, and sends nothing. The outcome lines sit by the save
 * button, where the person tapped. The values are held by the screen, so what was typed survives
 * a lost connection, a conflict and a change of section.
 */
export function InvoicingSettingsForm({
  values,
  onChange,
  nextInvoiceNumber,
  saving = false,
  error = null,
  offline = false,
  onSave,
  onTry,
  onInvalid,
  testID = "invoicing-settings-form",
}: InvoicingSettingsFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [fieldErrors, setFieldErrors] = useState<InvoicingSettingsFieldErrors>({});
  const [tried, setTried] = useState(false);

  const change = (field: FieldSpec, text: string) => {
    onChange({ ...values, [field.key]: text });
    if (fieldErrors[field.error]) {
      setFieldErrors((prev) => ({ ...prev, [field.error]: undefined }));
    }
  };

  const submit = () => {
    if (offline || saving) {
      return;
    }
    onTry?.();
    setTried(true);
    // Every field is checked first: anything the server would refuse shows a line, nothing is sent.
    const errors = validateInvoicingSettingsFields(values);
    const payload = hasFieldErrors(errors) ? null : buildUpdateInvoicingSettingsRequest(values);
    if (!payload) {
      setFieldErrors(errors);
      onInvalid?.();
      return;
    }
    setFieldErrors({});
    onSave(payload);
  };

  return (
    <View style={styles.base} testID={testID}>
      {FIELDS.map((field) => (
        <FormField key={field.key} label={field.label} error={fieldErrors[field.error]}>
          <TextField
            value={values[field.key]}
            onChangeText={(text) => change(field, text)}
            accessibilityLabel={field.label}
            keyboardType={field.keyboardType}
            inputMode={field.inputMode}
            autoComplete={field.autoComplete}
            testID={`${testID}-${field.id}`}
          />
        </FormField>
      ))}

      <Text color="secondary" tabular testID={`${testID}-next-number`}>
        {nextInvoiceFormatLine(nextInvoiceNumber)}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && hasFieldErrors(fieldErrors) ? (
        <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} />
      ) : null}
      {offline ? null : (
        <Button
          label={INVOICING_SETTINGS_FORM.save}
          pending={saving}
          testID={`${testID}-submit`}
          onPress={submit}
        />
      )}
    </View>
  );
}
