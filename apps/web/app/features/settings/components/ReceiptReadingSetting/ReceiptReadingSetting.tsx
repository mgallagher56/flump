import type { ReceiptReadingStatusResponse } from "@flump/api-contract";
import { RECEIPT_READING_SETTING } from "@flump/copy/receiptReading";
import { LiveRegion, Switch } from "@repo/ui";
import { useEffect, useState } from "react";
import type { FC } from "react";
import { receiptReadingClient } from "~/features/tax/receiptReading";
import type { ReceiptReadingClient } from "~/features/tax/receiptReading";
import { receiptReadingSettingRecipe } from "./ReceiptReadingSetting.styles";

export interface ReceiptReadingSettingProps {
  /** The calls it makes. The real `/api` client unless a story or test passes its own. */
  client?: Pick<ReceiptReadingClient, "status" | "setConsent">;
}

/**
 * Settings' "Receipt reading" switch: the same opt-in the expense form's first press turns on, and
 * the way to withdraw it. Shown while receipt reading is open to this person, and to
 * anyone who has it turned on, so it can always be withdrawn.
 */
export const ReceiptReadingSetting: FC<ReceiptReadingSettingProps> = ({
  client = receiptReadingClient,
}) => {
  const classes = receiptReadingSettingRecipe();
  const [status, setStatus] = useState<ReceiptReadingStatusResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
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
  }, [client]);

  // Turned off while closed: it stays, disabled, to say so until the page is left.
  if (!status || !(status.enabled || status.optedIn || message)) {
    return null;
  }

  const change = async (enabled: boolean) => {
    setSaving(true);
    setMessage("");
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
    <div className={classes.root} data-testid="settings-receipt-reading">
      <Switch
        checked={status.optedIn}
        disabled={saving || !(status.enabled || status.optedIn)}
        hint={status.optedIn ? RECEIPT_READING_SETTING.hintOn : RECEIPT_READING_SETTING.hintOff}
        id="receipt-reading-switch"
        label={RECEIPT_READING_SETTING.label}
        onChange={(e) => void change(e.target.checked)}
      />
      {/* Each choice's result is spoken once; cleared at each change, so a repeat is spoken too. */}
      <LiveRegion announceInitial className={classes.message} debounceMs={0} message={message} />
    </div>
  );
};
