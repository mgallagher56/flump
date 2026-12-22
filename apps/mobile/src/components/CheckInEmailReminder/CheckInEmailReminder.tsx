import { CHECK_IN_REMINDER_CONSENT } from "@flump/api-contract";
import { SAVE } from "@flump/copy/settings";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./CheckInEmailReminder.styles";

export interface CheckInEmailReminderProps {
  /** On when this account asked for the reminder email, as the server last said. */
  value: boolean;
  /** Asks the server to change it; the caller passes the saved value back. */
  onChange: (next: boolean) => void;
  /** Saving: announced as busy and presses are ignored. */
  busy?: boolean;
  /** Offline: the choice is saved online only. */
  disabled?: boolean;
  /** The last change failed: says so under the switch. */
  failed?: boolean;
}

/**
 * The monthly check-in reminder email on Preferences (E30 PR3), under the check-in day as on web's
 * Settings. Off until turned on, in the consent wording web shows (`CHECK_IN_REMINDER_CONSENT`), word
 * for word: the email has no figures in it. Shown only while Flump can send them.
 */
export function CheckInEmailReminder({
  value,
  onChange,
  busy = false,
  disabled = false,
  failed = false,
}: CheckInEmailReminderProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base}>
      <Switch
        label={CHECK_IN_REMINDER_CONSENT.label}
        hint={CHECK_IN_REMINDER_CONSENT.hint}
        value={value}
        busy={busy}
        disabled={disabled}
        testID="settings-check-in-email-reminder"
        onValueChange={onChange}
      />
      {failed ? (
        <Text
          textStyle="body.sm"
          color="danger"
          accessibilityLiveRegion="polite"
          testID="settings-check-in-email-reminder-error"
        >
          {SAVE.failed}
        </Text>
      ) : null}
    </View>
  );
}
