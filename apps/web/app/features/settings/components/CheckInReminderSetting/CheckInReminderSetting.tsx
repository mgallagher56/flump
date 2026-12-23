import { CHECK_IN_REMINDER_CONSENT } from "@flump/api-contract";
import { Switch } from "@repo/ui";
import type { FC } from "react";
import { statusText } from "~/components/structure/sectionLayout.styles";
import { CHECK_IN_DAY_ERROR } from "~/features/settings/components/CheckInDaySetting/CheckInDaySetting";
import { reminderRow } from "./CheckInReminderSetting.styles";

export interface CheckInReminderSettingProps {
  /** Whether reminder emails are on, as saved (or as being saved). */
  optedIn: boolean;
  /** A change is on its way to the server. */
  pending: boolean;
  /** The last change did not save: the switch shows the saved state again. */
  failed: boolean;
  onToggle: (optedIn: boolean) => void;
}

/**
 * "Email me a reminder" under the check-in day (E30 PR3). Shown only while the server can send
 * reminders (never an opt-in that does nothing). The label and hint are the consent wording, kept
 * in one place (CHECK_IN_REMINDER_CONSENT) with its version, which the save sends. Saves as soon
 * as it changes, like the day select, and says so in the same words if the save fails.
 */
export const CheckInReminderSetting: FC<CheckInReminderSettingProps> = ({
  optedIn,
  pending,
  failed,
  onToggle,
}) => (
  <div className={reminderRow()} data-testid="check-in-reminder">
    <Switch
      checked={optedIn}
      disabled={pending}
      hint={CHECK_IN_REMINDER_CONSENT.hint}
      id="check-in-reminder-switch"
      label={CHECK_IN_REMINDER_CONSENT.label}
      onChange={(event) => onToggle(event.currentTarget.checked)}
    />
    {failed ? (
      <p
        className={statusText({ tone: "danger" })}
        data-testid="check-in-reminder-error"
        id="check-in-reminder-error"
        role="alert"
      >
        {CHECK_IN_DAY_ERROR}
      </p>
    ) : null}
  </div>
);
