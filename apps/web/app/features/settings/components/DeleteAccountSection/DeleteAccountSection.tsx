import { WEB_DELETE } from "@flump/copy/accountData";
import { UserX } from "@flump/icons/web";
import { Button, Card, ConfirmDialog, PageSection } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { useEffect, useRef, useState } from "react";
import type { FC } from "react";
import { DELETE_ACCOUNT_CONFIRMATION, RECENT_LOGIN_MESSAGE } from "~/features/settings/account";
import type { AllowedReturnPath, DeleteAccountStatus } from "~/features/settings/account";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import {
  actionRow,
  actionWords,
  compactCard,
  compactSection,
  sectionCard,
} from "~/features/settings/settings.styles";
import { useUkRules } from "~/hooks/useUkRules";
import { deleteDialogBody, deleteList } from "./DeleteAccountSection.styles";

export const IDENTITY_PENDING_MESSAGE =
  "Your data has been deleted, but we could not finish removing your login. Try again.";

const FAILURE_MESSAGES: Partial<Record<DeleteAccountStatus, string>> = {
  rate_limited: WEB_DELETE.rateLimited,
  recent_login_required: RECENT_LOGIN_MESSAGE,
  failed: WEB_DELETE.failed,
};

export interface DeleteAccountSectionProps {
  /** Outcome of the latest delete request, from the settings route action. */
  status: DeleteAccountStatus;
  /** Sends the delete request with the confirmation phrase. */
  onConfirm: () => void;
  /** Where "Sign in again" comes back to. Defaults to the settings Data tab. */
  reauthReturnPath?: AllowedReturnPath;
  /** False where "Download your data" is not offered, so the description does not mention it. */
  offerDownload?: boolean;
  /** The Settings Data tab's compact look: no header rule, no tile, a smaller card. */
  compact?: boolean;
}

/**
 * "Delete your account": a danger row and a type-to-confirm dialog. The dialog stays open on
 * failure and on `identity_pending`, where repeating the request finishes the deletion.
 */
export const DeleteAccountSection: FC<DeleteAccountSectionProps> = ({
  status,
  onConfirm,
  compact = false,
  reauthReturnPath,
  offerDownload = true,
}) => {
  const [open, setOpen] = useState(false);
  // Failures from an earlier attempt are not shown again when the dialog is reopened.
  const [attempted, setAttempted] = useState(false);
  // Blocks a second submit before the pending status has rendered (a fast double click).
  const inFlight = useRef(false);

  useEffect(() => {
    if (status !== "submitting") {
      inFlight.current = false;
    }
  }, [status]);

  const identityPending = status === "identity_pending";
  const needsSignIn = attempted && status === "recent_login_required";
  const ukRules = useUkRules();
  const error = identityPending
    ? IDENTITY_PENDING_MESSAGE
    : attempted
      ? (FAILURE_MESSAGES[status] ?? null)
      : null;

  const handleConfirm = () => {
    if (inFlight.current || status === "submitting") {
      return;
    }
    inFlight.current = true;
    setAttempted(true);
    onConfirm();
  };

  return (
    <PageSection
      className={compact ? compactSection() : undefined}
      headingId="delete-account-heading"
      icon={UserX}
      id="delete-account-section"
      title={WEB_DELETE.heading}
      tone="neutral"
    >
      <Card grain="standard" className={cx(sectionCard(), compact && compactCard())}>
        {/* Subtle danger at rest (owner item 25); the confirmation dialog carries the full danger button. */}
        <div className={actionRow()}>
          <p className={actionWords()}>
            {offerDownload ? WEB_DELETE.description : "This deletes your Flump account."}
          </p>
          <Button
            data-testid="delete-account-trigger"
            id="delete-account-trigger"
            size="sm"
            type="button"
            variant="dangerSubtle"
            onClick={() => {
              setAttempted(false);
              setOpen(true);
            }}
          >
            {WEB_DELETE.trigger}
          </Button>
        </div>

        <ConfirmDialog
          scope="bulk"
          id="delete-account-dialog"
          open={open}
          onOpenChange={setOpen}
          title={WEB_DELETE.confirmTitle}
          description={
            <div className={deleteDialogBody()}>
              <span>{WEB_DELETE.listIntro}</span>
              <ul className={deleteList()}>
                {WEB_DELETE.list(ukRules).map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <span>{WEB_DELETE.retention}</span>
              <span>{WEB_DELETE.final}</span>
            </div>
          }
          confirmLabel={identityPending ? "Try again" : WEB_DELETE.confirm}
          pendingLabel={WEB_DELETE.pending}
          tone="danger"
          requireText={DELETE_ACCOUNT_CONFIRMATION}
          pending={status === "submitting"}
          keepFocusWhilePending
          error={error}
          errorAction={
            needsSignIn ? <SignInAgainButton returnPath={reauthReturnPath} /> : undefined
          }
          onConfirm={handleConfirm}
        />
      </Card>
    </PageSection>
  );
};
