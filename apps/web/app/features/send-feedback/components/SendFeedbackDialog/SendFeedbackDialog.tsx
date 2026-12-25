import { FEEDBACK } from "@flump/copy/feedback";
import { Dialog } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useFetcher, useLocation } from "react-router";
import type { SendFeedbackActionData } from "~/routes/app.send-feedback";
import { feedbackSource } from "../../feedbackSource";
import { SendFeedbackForm } from "../SendFeedbackForm/SendFeedbackForm";
import type { SendFeedbackStatus, SendFeedbackValues } from "../SendFeedbackForm/SendFeedbackForm";
import { sendFeedbackDialogBody } from "./SendFeedbackDialog.styles";

/** The resource route that sends the note to the API with the session's token. */
export const SEND_FEEDBACK_ACTION = "/app/send-feedback";

export interface SendFeedbackDialogProps {
  open: boolean;
  onClose: () => void;
  initialMessage?: string;
  /** Where focus goes on close when the opener has gone (the All features grid closes). */
  returnFocusTo?: () => HTMLElement | null;
}

interface Draft {
  content: string;
  key: string;
}

/**
 * "Send feedback" from the All features grid and the footer: a short form stored by Flump and read by
 * the owner in the feedback inbox. Replaces the old mailto link (spec 11 Dec 2026). Once the note
 * is sent the title says so and the line asking for one goes. Each opening starts afresh.
 */
export const SendFeedbackDialog: FC<SendFeedbackDialogProps> = ({
  open,
  onClose,
  initialMessage,
  returnFocusTo,
}) => {
  const fetcher = useFetcher<SendFeedbackActionData>();
  const { pathname } = useLocation();
  // The answer on the fetcher when the last send began: anything else is this send's answer.
  // Null until the first send.
  const [sentOver, setSentOver] = useState<{ earlier: unknown } | null>(null);
  // One key per draft: a retry of the same words replays the first answer instead of sending
  // twice, and changed words are a new note with a new key.
  const [draft, setDraft] = useState<Draft | null>(null);
  // Cleared on opening, not on closing, so the title does not change back while the dialog closes.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setSentOver(null);
      setDraft(null);
    }
  }

  const result = fetcher.data;
  const answered = sentOver !== null && fetcher.state === "idle" && result !== sentOver.earlier;
  let status: SendFeedbackStatus = "editing";
  if (sentOver !== null) {
    status = !answered ? "sending" : result?.success ? "sent" : "failed";
  }
  const error = answered && result?.success === false && result.error ? result.error : null;
  const sent = status === "sent";

  const send = (values: SendFeedbackValues) => {
    const content = `${values.kind}\n${values.message}`;
    const key = draft?.content === content ? draft.key : crypto.randomUUID();
    setDraft({ content, key });
    setSentOver({ earlier: fetcher.data });
    void fetcher.submit(
      { kind: values.kind, message: values.message, source: feedbackSource(pathname), key },
      { method: "POST", action: SEND_FEEDBACK_ACTION },
    );
  };

  return (
    <Dialog
      description={sent ? undefined : FEEDBACK.intro}
      id="send-feedback-dialog"
      open={open}
      returnFocusTo={returnFocusTo}
      title={sent ? FEEDBACK.sentTitle : FEEDBACK.title}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      {open ? (
        <div className={sendFeedbackDialogBody()}>
          <SendFeedbackForm
            error={error}
            initialMessage={initialMessage}
            status={status}
            onClose={onClose}
            onSubmit={send}
          />
        </div>
      ) : null}
    </Dialog>
  );
};
