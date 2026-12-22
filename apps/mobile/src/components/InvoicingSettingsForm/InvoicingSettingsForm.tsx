import { FIX_FIELDS } from "@flump/copy/accountForms";
import { INVOICING_SETTINGS_FORM, nextInvoiceFormatLine } from "@flump/copy/invoicing";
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
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { factGridStyles } from "../../theme/factGrid";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput, parseMoneyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { WholeNumberInput, parseWholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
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
  /** A figure: pounds or a whole number, drawn in tabular figures. Text when left out. */
  figure?: "money" | "whole";
  keyboardType?: TextInputProps["keyboardType"];
  inputMode?: TextInputProps["inputMode"];
  autoComplete?: TextInputProps["autoComplete"];
}

/** Web's eight fields, in web's order. */
const FIELDS: ReadonlyArray<FieldSpec> = [
  {
    key: "defaultHourlyRateText",
    error: "defaultHourlyRate",
    // Read when drawn: it names the person's currency.
    get label() {
      return INVOICING_SETTINGS_FORM.defaultHourlyRateLabel;
    },
    id: "default-rate",
    figure: "money",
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
    figure: "whole",
  },
  {
    key: "defaultPaymentTermsDaysText",
    error: "defaultPaymentTermsDays",
    label: INVOICING_SETTINGS_FORM.defaultPaymentTermsDaysLabel,
    id: "payment-terms",
    figure: "whole",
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
  // On a wide page the eight fields sit three across, 16 apart both ways, as web's `formGrid` from
  // `md`; anywhere else one under another, 16 apart, as before. Only the styles change, so what is
  // typed and a field's focus stay as the tablet turns.
  const { wide } = usePageLayout();
  const grid = useMemo(() => factGridStyles(theme, 3, "4", "4"), [theme]);
  const cell = wide ? grid.cell : undefined;
  const [fieldErrors, setFieldErrors] = useState<InvoicingSettingsFieldErrors>({});
  const [tried, setTried] = useState(false);

  const change = (field: FieldSpec, text: string) => {
    onChange({ ...values, [field.key]: text });
    if (fieldErrors[field.error]) {
      setFieldErrors((prev) => ({ ...prev, [field.error]: undefined }));
    }
  };

  // A figure field reports its parsed number; the engine reads text, so a readable figure is sent
  // as plain digits ("1,204.50" as "1204.5") and an unreadable one as typed, for its field line.
  const changeFigure = (field: FieldSpec, parsed: number | null, text: string) =>
    change(field, parsed !== null ? String(parsed) : text);

  // While a save is in flight the fields are read-only, so nothing typed then is lost when the
  // saved settings come back.
  const renderInput = (field: FieldSpec) => {
    const inputTestID = `${testID}-${field.id}`;
    const text = values[field.key];
    if (field.figure === "money") {
      return (
        <CurrencyInput
          value={parseMoneyInput(text)}
          onValueChange={(parsed, typed) => changeFigure(field, parsed, typed)}
          accessibilityLabel={field.label}
          editable={!saving}
          testID={inputTestID}
        />
      );
    }
    if (field.figure === "whole") {
      return (
        <WholeNumberInput
          value={parseWholeNumberInput(text)}
          onValueChange={(parsed, typed) => changeFigure(field, parsed, typed)}
          accessibilityLabel={field.label}
          editable={!saving}
          testID={inputTestID}
        />
      );
    }
    return (
      <TextField
        value={text}
        onChangeText={(typed) => change(field, typed)}
        accessibilityLabel={field.label}
        keyboardType={field.keyboardType}
        inputMode={field.inputMode}
        autoComplete={field.autoComplete}
        editable={!saving}
        testID={inputTestID}
      />
    );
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
      <View style={wide ? grid.grid : styles.fields} testID={`${testID}-fields`}>
        {FIELDS.map((field) => (
          <View key={field.key} style={cell} testID={`${testID}-${field.id}-cell`}>
            <FormField label={field.label} error={fieldErrors[field.error]}>
              {renderInput(field)}
            </FormField>
          </View>
        ))}
      </View>

      <Text color="secondary" tabular testID={`${testID}-next-number`}>
        {nextInvoiceFormatLine(nextInvoiceNumber)}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && hasFieldErrors(fieldErrors) ? (
        <InlineAlert haptic={false} message={FIX_FIELDS} testID={`${testID}-fix`} />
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
