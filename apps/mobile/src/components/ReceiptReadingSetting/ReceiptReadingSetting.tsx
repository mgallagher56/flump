import type { ReceiptReadingStatusResponse } from "@flump/api-contract";
import { RECEIPT_READING_SETTING } from "@flump/copy/receiptReading";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import type { ReceiptReadingClient } from "../../data/receiptReading";
import { useAnnounceOnIos } from "../../device/announceOnIos";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./ReceiptReadingSetting.styles";

export interface ReceiptReadingSettingProps {
  /** The calls it makes: the app's clients, or the gallery's or a test's own. */
  client: Pick<ReceiptReadingClient, "status" | "setConsent">;
  /** No connection: the switch is disabled and nothing is sent. */
  offline?: boolean;
}

/**
 * The "Receipt reading" switch on Settings, Data (web's `ReceiptReadingSetting`): the same opt-in
 * the expense form's first press turns on, and the way to withdraw it. Shown while receipt reading
 * is open to this person, and to anyone who has it turned on, so it can always be withdrawn.
 */
export function ReceiptReadingSetting({ client, offline = false }: ReceiptReadingSettingProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [status, setStatus] = useState<ReceiptReadingStatusResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Read out on iOS; the line's live region reaches Android only.
  useAnnounceOnIos(message);

  useEffect(() => {
    if (offline || status) {
      return;
    }
    const controller = new AbortController();
    client
      .status(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setStatus(next);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [client, offline, status]);

  // Turned off while closed: it stays, disabled, to say so until the page is left.
  if (!status || !(status.enabled || status.optedIn || message)) {
    return null;
  }

  const change = async (enabled: boolean) => {
    setSaving(true);
    setMessage(null);
    try {
      setStatus(await client.setConsent(enabled));
      setMessage(enabled ? RECEIPT_READING_SETTING.turnedOn : RECEIPT_READING_SETTING.turnedOff);
    } catch {
      setMessage(RECEIPT_READING_SETTING.failed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.base} testID="settings-receipt-reading">
      <Switch
        quietState
        label={RECEIPT_READING_SETTING.label}
        hint={status.optedIn ? RECEIPT_READING_SETTING.hintOn : RECEIPT_READING_SETTING.hintOff}
        value={status.optedIn}
        busy={saving}
        disabled={offline || !(status.enabled || status.optedIn)}
        testID="receipt-reading-switch"
        onValueChange={(next) => void change(next)}
      />
      {message ? (
        <Text
          textStyle="body.sm"
          color="secondary"
          accessibilityLiveRegion="polite"
          testID="receipt-reading-message"
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}
