import { typePhraseLabel, WEB_FINISH_DELETION } from "@flump/copy/accountData";
import { Button, Card, FormField, TextInput } from "@repo/ui";
import { useEffect, useRef, useState } from "react";
import type { FC, FormEvent } from "react";
import { statusText } from "~/components/structure/sectionLayout.styles";
import { SignInAgainButton } from "~/components/structure/SignInAgainButton/SignInAgainButton";
import { DELETE_ACCOUNT_CONFIRMATION } from "~/features/settings/account";
import type { DeleteAccountStatus } from "~/features/settings/account";
import { ACCOUNT_DELETION_PENDING_PATH } from "~/features/sign-in/returnPaths";
import { RECENT_LOGIN_MESSAGE } from "~/utils/recentLogin";
import {
  finishActions,
  finishCard,
  finishCopy,
  finishForm,
  finishHeading,
  finishOutcome,
} from "./FinishDeletionPanel.styles";

const OUTCOME_MESSAGES: Partial<Record<DeleteAccountStatus, string>> = {
  identity_pending: WEB_FINISH_DELETION.identityPending,
  recent_login_required: RECENT_LOGIN_MESSAGE,
  rate_limited: WEB_FINISH_DELETION.rateLimited,
  failed: WEB_FINISH_DELETION.failed,
};

export interface FinishDeletionPanelProps {
  /** Outcome of the latest delete request, from the settings route action. */
  status: DeleteAccountStatus;
  /** Repeats the delete request; the backend finishes removing the login. */
  onConfirm: () => void;
}

/**
 * Last step of an account deletion that stopped half way: the data is gone but the login is not.
 * Typing DELETE and confirming repeats the (safe to repeat) delete request.
 */
export const FinishDeletionPanel: FC<FinishDeletionPanelProps> = ({ status, onConfirm }) => {
  const [typed, setTyped] = useState("");
  const [attempted, setAttempted] = useState(false);
  // Blocks a second submit before the pending status has rendered (a fast double click).
  const inFlight = useRef(false);
  useEffect(() => {
    if (status !== "submitting") {
      inFlight.current = false;
    }
  }, [status]);

  const pending = status === "submitting";
  const matches = typed.trim().toLowerCase() === DELETE_ACCOUNT_CONFIRMATION.toLowerCase();
  const message = attempted && !pending ? OUTCOME_MESSAGES[status] : undefined;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!matches || pending || inFlight.current) {
      return;
    }
    inFlight.current = true;
    setAttempted(true);
    onConfirm();
  };

  return (
    <Card
      grain="standard"
      as="section"
      aria-labelledby="finish-deletion-heading"
      className={finishCard()}
      id="finish-deletion-panel"
      data-testid="finish-deletion-panel"
    >
      <h1 className={finishHeading()} id="finish-deletion-heading">
        {WEB_FINISH_DELETION.heading}
      </h1>
      <p className={finishCopy()}>{WEB_FINISH_DELETION.deleted}</p>
      <p className={finishCopy()}>{WEB_FINISH_DELETION.lastStep}</p>
      <form className={finishForm()} onSubmit={handleSubmit} noValidate>
        <FormField
          id="finish-deletion-confirmation"
          label={typePhraseLabel(DELETE_ACCOUNT_CONFIRMATION)}
        >
          {(field) => (
            <TextInput
              id={field.id}
              aria-describedby={field.describedBy}
              autoComplete="off"
              readOnly={pending}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          )}
        </FormField>
        <div className={finishActions()}>
          <Button
            id="finish-deletion-submit"
            data-testid="finish-deletion-submit"
            type="submit"
            variant="danger"
            // While pending the button stays focusable (aria-disabled, clicks ignored) so focus
            // never drops to the page body.
            disabled={!matches && !pending}
            pending={pending}
          >
            {pending
              ? WEB_FINISH_DELETION.pending
              : status === "identity_pending" && attempted
                ? WEB_FINISH_DELETION.retry
                : WEB_FINISH_DELETION.confirm}
          </Button>
        </div>
      </form>
      {/* Server outcomes are announced on their own, not as a problem with the typed text. */}
      {message ? (
        <div className={finishOutcome()}>
          <p className={statusText({ tone: "danger" })} role="alert">
            {message}
          </p>
          {status === "recent_login_required" ? (
            <SignInAgainButton returnPath={ACCOUNT_DELETION_PENDING_PATH} />
          ) : null}
        </div>
      ) : null}
    </Card>
  );
};
