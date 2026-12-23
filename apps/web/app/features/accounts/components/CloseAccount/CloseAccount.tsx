import { CLOSE_ACCOUNT } from "@flump/copy/accountForms";
import { Button, ConfirmDialog, InlineAlert } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import type { FetcherOutcomeStatus } from "~/features/feedback/hooks/useFetcherOutcome";
import { closedText, closeRoot } from "./CloseAccount.styles";

export interface CloseAccountProps {
  accountName: string;
  /** The day it was closed, "YYYY-MM-DD"; null while it is open. */
  closedOn: string | null;
  /** The person shares it with their household, so the question says that closing ends that. */
  sharedWithHousehold?: boolean;
  status: FetcherOutcomeStatus;
  error: string | null;
  onClose: () => void;
  onReopen: () => void;
  /** Clears the last attempt's error, when the question opens or goes. */
  onDismiss: () => void;
}

/**
 * Closes an account the person no longer has, keeping its past months (owner, 22 Dec 2026). An open
 * account shows the button, whose question says what changes: today's balance and any linked budget
 * line go to £0. A closed one says when it closed and can be opened again, which asks nothing.
 */
export const CloseAccount: FC<CloseAccountProps> = ({
  accountName,
  closedOn,
  sharedWithHousehold = false,
  status,
  error,
  onClose,
  onReopen,
  onDismiss,
}) => {
  const [asking, setAsking] = useState(false);
  const pending = status === "pending";
  // Closed: the question is answered, so an account opened again never shows it unasked.
  if (closedOn && asking) {
    setAsking(false);
  }

  if (closedOn) {
    return (
      <div className={closeRoot()} data-testid="account-closed" id="account-closed">
        <p className={closedText()}>{CLOSE_ACCOUNT.closedLine(closedOn)}</p>
        <Button
          data-testid="account-reopen"
          id="account-reopen"
          onClick={onReopen}
          pending={pending}
          size="sm"
          type="button"
          variant="outline"
        >
          {pending ? CLOSE_ACCOUNT.reopening : CLOSE_ACCOUNT.reopen}
        </Button>
        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      </div>
    );
  }

  return (
    <div className={closeRoot()}>
      <Button
        data-testid="account-close"
        id="account-close"
        onClick={() => {
          onDismiss();
          setAsking(true);
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        {CLOSE_ACCOUNT.open}
      </Button>
      <ConfirmDialog
        confirmLabel={CLOSE_ACCOUNT.confirm}
        description={
          sharedWithHousehold ? CLOSE_ACCOUNT.sharedConsequence : CLOSE_ACCOUNT.consequence
        }
        error={error}
        id="account-close-dialog"
        keepFocusWhilePending
        onConfirm={onClose}
        onOpenChange={(open) => {
          setAsking(open);
          if (!open) {
            onDismiss();
          }
        }}
        open={asking}
        pending={pending}
        pendingLabel={CLOSE_ACCOUNT.closing}
        scope="single"
        title={CLOSE_ACCOUNT.title(accountName)}
      />
    </div>
  );
};
