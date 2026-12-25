import { FEEDBACK } from "@flump/copy/feedback";
import * as Crypto from "expo-crypto";
import { useRef, useState } from "react";
import { Screen } from "../../components/Screen/Screen";
import { SendFeedbackForm } from "../../components/SendFeedbackForm/SendFeedbackForm";
import type {
  SendFeedbackStatus,
  SendFeedbackValues,
} from "../../components/SendFeedbackForm/SendFeedbackForm";
import { useApi } from "../../data/ApiProvider";
import { sendFeedback } from "../../data/feedback";
import type { FeedbackSendResult } from "../../data/feedback";
import { appVersion } from "../../device/appVersion";
import { feedbackPlatform, feedbackSource } from "../../features/support/feedback";

export interface SendFeedbackProps {
  /** The screen it was opened from (`more`), sent as `mobile.<screen>`. */
  from?: string | null;
  initialMessage?: string;
  /** Restored offline: nothing can be sent, and the form says why. */
  offline?: boolean;
  /** Leaves the screen (Cancel, or Close once sent). */
  onClose: () => void;
  /** Makes an idempotency key, one per draft (expo-crypto's UUID in the app). */
  newKey?: () => string;
}

const ERROR_FOR: Record<Exclude<FeedbackSendResult["status"], "sent">, string> = {
  offline: FEEDBACK.offlineFailed,
  invalid: FEEDBACK.invalid,
  rateLimited: FEEDBACK.rateLimited,
  inProgress: FEEDBACK.inProgress,
  failed: FEEDBACK.failed,
};

/**
 * "Send feedback" from More (spec 11 Dec 2026, Phone): web's form on a page of its own, sending
 * `POST /feedback` with the screen's source key, this build's version and `ios` or `android`. One
 * key per distinct words, as web's dialog: a retry of the same words replays the first answer instead of
 * storing the note twice, and changed words are a new note. Offline nothing is queued: the form
 * says the note was not sent and keeps the words.
 */
export function SendFeedback({
  from,
  initialMessage,
  offline = false,
  onClose,
  newKey = Crypto.randomUUID,
}: SendFeedbackProps) {
  const api = useApi();
  const [status, setStatus] = useState<SendFeedbackStatus>("editing");
  const [error, setError] = useState<string | null>(null);
  // One key per distinct content for the life of the screen: words edited from A to B and back to
  // A retry with A's first key, so the first answer is replayed and A is never stored twice.
  const keys = useRef(new Map<string, string>());
  const busy = useRef(false);

  const send = async (values: SendFeedbackValues) => {
    if (busy.current) {
      return;
    }
    const content = `${values.kind}\n${values.message}`;
    let key = keys.current.get(content);
    if (key === undefined) {
      key = newKey();
      keys.current.set(content, key);
    }
    busy.current = true;
    setStatus("sending");
    const result = await sendFeedback(
      api,
      {
        kind: values.kind,
        message: values.message,
        source: feedbackSource(from),
        appVersion: appVersion(),
        platform: feedbackPlatform(),
      },
      key,
    );
    busy.current = false;
    if (result.status === "sent") {
      setError(null);
      setStatus("sent");
      return;
    }
    setError(ERROR_FOR[result.status]);
    setStatus("failed");
  };

  return (
    <Screen edges={["right", "left", "bottom"]} keyboardAware testID="send-feedback">
      <SendFeedbackForm
        status={status}
        error={error}
        initialMessage={initialMessage}
        offline={offline}
        onSubmit={(values) => void send(values)}
        onEdit={() => setStatus((now) => (now === "failed" ? "editing" : now))}
        onClose={onClose}
      />
    </Screen>
  );
}
