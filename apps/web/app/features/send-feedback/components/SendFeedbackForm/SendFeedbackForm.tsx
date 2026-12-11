import { FEEDBACK_MESSAGE_MAX, FeedbackKind } from "@flump/api-contract";
import { Button, controlProps, FormActions, FormField, InlineAlert, Select } from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import {
  sendFeedbackForm,
  sendFeedbackMessage,
  sendFeedbackSent,
  sendFeedbackSentText,
  sendFeedbackSmallPrint,
} from "./SendFeedbackForm.styles";

export type SendFeedbackStatus = "editing" | "sending" | "sent" | "failed";

export interface SendFeedbackValues {
  kind: FeedbackKind;
  message: string;
}

export interface SendFeedbackFormProps {
  status: SendFeedbackStatus;
  /** Why the last send failed, shown above the buttons while `status` is `failed`. */
  error?: string | null;
  onSubmit: (values: SendFeedbackValues) => void;
  onClose: () => void;
}

const FEEDBACK_KIND_OPTIONS: ReadonlyArray<{ value: FeedbackKind; label: string }> = [
  { value: "bug", label: "Something is not working" },
  { value: "problem", label: "Something is hard to use" },
  { value: "idea", label: "An idea" },
];

/** The spec's note, word for word. */
export const FEEDBACK_PRIVACY_HINT =
  "Please leave out account numbers and amounts unless they help explain it.";

export const FEEDBACK_SENT_TEXT = "Feedback sent. Thank you for taking the time.";

const FALLBACK_ERROR = "We could not send your feedback. Your message is still here. Try again.";

/**
 * The "Send feedback" form: what it is about, the message, and a note to leave out account
 * numbers and amounts. Only these two fields are typed; the dialog adds the page's source key.
 * A failed send keeps what was typed.
 */
export const SendFeedbackForm: FC<SendFeedbackFormProps> = ({
  status,
  error = null,
  onSubmit,
  onClose,
}) => {
  const [kind, setKind] = useState("");
  const [message, setMessage] = useState("");
  const [tried, setTried] = useState(false);
  const sending = status === "sending";

  if (status === "sent") {
    return (
      <div className={sendFeedbackSent()}>
        {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on a paragraph; <output> is a form-associated element */}
        <p className={sendFeedbackSentText()} role="status">
          {FEEDBACK_SENT_TEXT}
        </p>
        <FormActions>
          <Button type="button" onClick={onClose}>
            Close
          </Button>
        </FormActions>
      </div>
    );
  }

  const parsedKind = FeedbackKind.safeParse(kind);
  const trimmed = message.trim();
  const kindError = tried && !parsedKind.success ? "Choose what it is about" : undefined;
  const messageError = tried && trimmed === "" ? "Write your message" : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (sending || !parsedKind.success || trimmed === "") {
      return;
    }
    onSubmit({ kind: parsedKind.data, message: trimmed });
  };

  return (
    <form className={sendFeedbackForm()} noValidate onSubmit={submit}>
      <FormField error={kindError} label="What is it about?" required>
        {(field) => (
          <Select
            {...controlProps(field)}
            disabled={sending}
            name="kind"
            options={FEEDBACK_KIND_OPTIONS}
            placeholder="Choose one"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          />
        )}
      </FormField>
      <FormField error={messageError} hint={FEEDBACK_PRIVACY_HINT} label="Your message" required>
        {(field) => (
          <textarea
            aria-describedby={field.describedBy}
            aria-invalid={field.invalid || undefined}
            className={sendFeedbackMessage()}
            disabled={sending}
            id={field.id}
            maxLength={FEEDBACK_MESSAGE_MAX}
            name="message"
            required
            rows={6}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        )}
      </FormField>
      <p className={sendFeedbackSmallPrint()}>
        We also send the name of the page you are on and the app version.
      </p>
      {status === "failed" ? (
        <InlineAlert tone="danger">{error ?? FALLBACK_ERROR}</InlineAlert>
      ) : null}
      <FormActions>
        <Button disabled={sending} type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={sending} type="submit">
          {sending ? "Sending…" : "Send feedback"}
        </Button>
      </FormActions>
    </form>
  );
};
