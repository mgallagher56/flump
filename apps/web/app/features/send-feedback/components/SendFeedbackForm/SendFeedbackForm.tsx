import { FEEDBACK_MESSAGE_MAX, FeedbackKind } from "@flump/api-contract";
import { FEEDBACK, FEEDBACK_KIND_OPTIONS } from "@flump/copy/feedback";
import { Button, controlProps, FormActions, FormField, InlineAlert, Select } from "@repo/ui";
import { useEffect, useId, useRef, useState } from "react";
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

/**
 * The "Send feedback" form: what it is about, the message, and a note to leave out account
 * numbers and amounts. Only these two fields are typed; the dialog adds the page's source key.
 * A failed send keeps what was typed.
 *
 * Focus never drops to the page: a refused check moves it to the first field with an error, the
 * send button stays focusable (pending) while sending, and a sent note moves it to Close, which
 * reads out the confirmation.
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
  const sent = status === "sent";
  const sentTextId = useId();
  const kindRef = useRef<HTMLSelectElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // The form (and the focused send button) unmounts once sent: focus Close, which reads the
  // confirmation as its description.
  useEffect(() => {
    if (sent) {
      closeRef.current?.focus();
    }
  }, [sent]);

  if (sent) {
    return (
      <div className={sendFeedbackSent()}>
        {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live region on a paragraph; <output> is a form-associated element */}
        <p className={sendFeedbackSentText()} id={sentTextId} role="status">
          {FEEDBACK.sent}
        </p>
        <FormActions>
          <Button aria-describedby={sentTextId} ref={closeRef} type="button" onClick={onClose}>
            {FEEDBACK.close}
          </Button>
        </FormActions>
      </div>
    );
  }

  const parsedKind = FeedbackKind.safeParse(kind);
  const trimmed = message.trim();
  const kindError = tried && !parsedKind.success ? FEEDBACK.kindRequired : undefined;
  const messageError = tried && trimmed === "" ? FEEDBACK.messageRequired : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (sending) {
      return;
    }
    if (!parsedKind.success) {
      kindRef.current?.focus();
      return;
    }
    if (trimmed === "") {
      messageRef.current?.focus();
      return;
    }
    onSubmit({ kind: parsedKind.data, message: trimmed });
    // The fields lock while sending: keep focus on the send button (pending, still focusable)
    // rather than on a field that is about to be disabled.
    sendRef.current?.focus();
  };

  return (
    <form className={sendFeedbackForm()} noValidate onSubmit={submit}>
      <FormField error={kindError} label={FEEDBACK.kindLabel} required>
        {(field) => (
          <Select
            {...controlProps(field)}
            disabled={sending}
            name="kind"
            ref={kindRef}
            options={FEEDBACK_KIND_OPTIONS}
            placeholder="Choose one"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          />
        )}
      </FormField>
      <FormField
        error={messageError}
        hint={FEEDBACK.privacyHint}
        label={FEEDBACK.messageLabel}
        required
      >
        {(field) => (
          <textarea
            aria-describedby={field.describedBy}
            aria-invalid={field.invalid || undefined}
            className={sendFeedbackMessage()}
            disabled={sending}
            id={field.id}
            maxLength={FEEDBACK_MESSAGE_MAX}
            name="message"
            ref={messageRef}
            required
            rows={6}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        )}
      </FormField>
      <p className={sendFeedbackSmallPrint()}>{FEEDBACK.smallPrintWeb}</p>
      {status === "failed" ? (
        <InlineAlert tone="danger">{error ?? FEEDBACK.failed}</InlineAlert>
      ) : null}
      <FormActions>
        <Button disabled={sending} type="button" variant="ghost" onClick={onClose}>
          {FEEDBACK.cancel}
        </Button>
        <Button pending={sending} ref={sendRef} type="submit">
          {sending ? FEEDBACK.sending : FEEDBACK.send}
        </Button>
      </FormActions>
    </form>
  );
};
