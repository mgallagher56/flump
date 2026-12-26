import type { PaymentDayFieldProps } from "./PaymentDayField";

const onChange = () => undefined;

export const paymentDayFieldStates = {
  notSet: { value: null, onChange },
  set: { value: 14, onChange },
  endOfMonth: { value: 31, onChange },
} satisfies Record<string, PaymentDayFieldProps>;
