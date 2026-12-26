import { PAYMENT_DAY, paymentDayOptions } from "@flump/copy/budgetPayments";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";

export interface PaymentDayFieldProps {
  value: number | null;
  onChange: (day: number | null) => void;
  disabled?: boolean;
  testID?: string;
}

export function PaymentDayField({
  value,
  onChange,
  disabled = false,
  testID = "payment-day",
}: PaymentDayFieldProps) {
  return (
    <FormField
      label={PAYMENT_DAY.label}
      hint={value !== null && value > 28 ? PAYMENT_DAY.shorterMonth : undefined}
    >
      <SelectField
        label={PAYMENT_DAY.label}
        editable={!disabled}
        options={paymentDayOptions(value)}
        value={value === null ? "" : String(value)}
        onChange={(day) => onChange(day === "" ? null : Number(day))}
        testID={testID}
      />
    </FormField>
  );
}
