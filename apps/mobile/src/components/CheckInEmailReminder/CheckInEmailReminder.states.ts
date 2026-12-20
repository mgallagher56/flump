import type { CheckInEmailReminderProps } from "./CheckInEmailReminder";

const onChange = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const checkInEmailReminderStates = {
  off: { value: false, onChange },
  on: { value: true, onChange },
  saving: { value: false, onChange, busy: true },
  offline: { value: true, onChange, disabled: true },
  failed: { value: false, onChange, failed: true },
} satisfies Record<string, CheckInEmailReminderProps>;
