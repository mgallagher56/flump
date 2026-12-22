import { FEEDBACK } from "@flump/copy/feedback";
import { Dialog } from "@repo/ui";
import { useRef, useState } from "react";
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
  /** Where focus goes on close when the opener has gone (the avatar menu's item unmounts). */
  returnFocusTo?: () => HTMLElement | null;
}

interface Draft {
  content: string;
  key: string;
}

/** One send of the form: its fetcher, status and idempotency key. Mounted only while open. */
const SendFeedbackBody: FC<{ onClose: () => void }> = ({ onClose }) => {
  const fetcher = useFetcher<SendFeedbackActionData>();
  const { pathname } = useLocation();
  // The answer on the fetcher when the last send began: anything else is this send's answer.
  // Null until the first send.
  const [sentOver, setSentOver] = useState<{ earlier: unknown } | null>(null);
  // One key per draft: a retry of the same words replays the first answer instead of sending
  // twice, and changed words are a new note with a new key.
  const draft = useRef<Draft | null>(null);

  const result = fetcher.data;
  const answered = sentOver !== null && fetcher.state === "idle" && result !== sentOver.earlier;
  let status: SendFeedbackStatus = "editing";
  if (sentOver !== null) {
    status = !answered ? "sending" : result?.success ? "sent" : "failed";
  }
  const error = answered && result?.success === false && result.error ? result.error : null;

  const send = (values: SendFeedbackValues) => {
    const content = `${values.kind}\n${values.message}`;
    if (draft.current?.content !== content) {
      draft.current = { content, key: crypto.randomUUID() };
    }
    setSentOver({ earlier: fetcher.data });
    void fetcher.submit(
      {
        kind: values.kind,
        message: values.message,
        source: feedbackSource(pathname),
        key: draft.current.key,
      },
      { method: "POST", action: SEND_FEEDBACK_ACTION },
    );
  };

  return (
    <div className={sendFeedbackDialogBody()}>
      <SendFeedbackForm error={error} status={status} onClose={onClose} onSubmit={send} />
    </div>
  );
};

/**
 * "Send feedback" from the avatar menu and the footer: a short form stored by Flump and read by
 * the owner in the feedback inbox. Replaces the old mailto link (spec 11 Dec 2026).
 */
export const SendFeedbackDialog: FC<SendFeedbackDialogProps> = ({
  open,
  onClose,
  returnFocusTo,
}) => (
  <Dialog
    description={FEEDBACK.intro}
    id="send-feedback-dialog"
    open={open}
    returnFocusTo={returnFocusTo}
    title={FEEDBACK.title}
    onOpenChange={(next) => {
      if (!next) {
        onClose();
      }
    }}
  >
    {open ? <SendFeedbackBody onClose={onClose} /> : null}
  </Dialog>
);
