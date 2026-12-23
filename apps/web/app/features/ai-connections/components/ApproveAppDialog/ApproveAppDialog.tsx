import {
  approveAppMessage,
  CONNECTED_APPS,
  connectedAppApproveTitle,
  connectedAppName,
} from "@flump/copy/connectAi";
import { ConfirmDialog } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { RECENT_LOGIN_MESSAGE } from "~/features/settings/account";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { CONNECT_AI_SETTINGS_PATH } from "~/features/sign-in/returnPaths";
import { isRecentLoginRequired } from "~/services/backend-error";
import { useNotify } from "../../useNotify";
import { appTitle } from "./ApproveAppDialog.styles";

/** The only messages the dialog shows; anything else falls back to a fixed line. */
const SAFE_MESSAGES = new Set<string>([CONNECTED_APPS.needsData, CONNECTED_APPS.approveFailed]);

export interface ApproveAppDialogProps {
  /** The app being approved; null while the dialog is closed. */
  app: { id: string; clientName: string | null } | null;
  /** The names of the data sets shared with AI. Unknown when left out. */
  sharedNames?: ReadonlyArray<string>;
  /** Whether names and details are shown to AI. */
  sharesDetails?: boolean;
  onApprove: (id: string) => Promise<void>;
  onClose: () => void;
}

/**
 * The approve step for an AI app that waits: names the app, and says what it can read and that it
 * may propose changes for review. One dialog for the request at the top of Connect AI and the row
 * under Connected apps, so both say the same.
 */
export const ApproveAppDialog: FC<ApproveAppDialogProps> = ({
  app,
  sharedNames,
  sharesDetails,
  onApprove,
  onClose,
}) => {
  const notify = useNotify();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const close = () => {
    setProblem(null);
    onClose();
  };
  const approve = async () => {
    if (!app) {
      return;
    }
    setPending(true);
    setProblem(null);
    try {
      await onApprove(app.id);
    } catch (error) {
      setProblem(
        isRecentLoginRequired(error)
          ? RECENT_LOGIN_MESSAGE
          : error instanceof Error && SAFE_MESSAGES.has(error.message)
            ? error.message
            : CONNECTED_APPS.approveFailed,
      );
      return;
    } finally {
      setPending(false);
    }
    close();
    notify(CONNECTED_APPS.approvedToast);
  };

  return (
    <ConfirmDialog
      // Focus starts on Cancel, so Enter alone never lets an app read figures.
      scope="bulk"
      confirmLabel={CONNECTED_APPS.approveConfirm}
      description={approveAppMessage(sharedNames, sharesDetails)}
      error={problem}
      errorAction={
        problem === RECENT_LOGIN_MESSAGE ? (
          <SignInAgainButton returnPath={CONNECT_AI_SETTINGS_PATH} />
        ) : undefined
      }
      id="approve-app-dialog"
      open={app !== null}
      pending={pending}
      pendingLabel="Approving"
      title={
        <span className={appTitle()}>
          {connectedAppApproveTitle(connectedAppName(app?.clientName ?? null))}
        </span>
      }
      onConfirm={approve}
      onOpenChange={(open) => {
        if (!open && !pending) {
          close();
        }
      }}
    />
  );
};
