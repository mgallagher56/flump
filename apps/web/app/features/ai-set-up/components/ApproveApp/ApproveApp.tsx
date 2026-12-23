import { AI_DATA_SET_NAME } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { CONNECTED_APPS, formatConnectedAppTime } from "@flump/copy/connectAi";
import { Button, Dialog, InlineAlert } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useMcpConnections } from "~/features/ai-connections/useMcpConnections";
import { RECENT_LOGIN_MESSAGE } from "~/features/settings/account";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import { AI_SET_UP_PATH } from "~/features/sign-in/returnPaths";
import { isRecentLoginRequired } from "~/services/backend-error";
import { smallPrint, tickList } from "../AiSetUpFrame/AiSetUpFrame.styles";
import { TickLine } from "../TickLine/TickLine";
import { approveBody, signedInLine, waitingApp, waitingLine } from "./ApproveApp.styles";

const COPY = AI_SET_UP.approve;
const MESSAGES = {
  needsData: CONNECTED_APPS.needsData,
  approveFailed: COPY.failed,
  disconnectFailed: COPY.refuseFailed,
};

export interface ApproveAppProps {
  app: { id: string; clientName: string | null; createdAt: string };
  dataSets: ReadonlyArray<AiDataSet>;
  sharesDetails: boolean;
  isOneOfSeveral: boolean;
  isConnectedToo: boolean;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onAnswered: () => void;
  onSignInAgain: () => void;
}

export const ApproveApp: FC<ApproveAppProps> = ({
  app,
  dataSets,
  sharesDetails,
  isOneOfSeveral,
  isConnectedToo,
  isOpen,
  onOpenChange,
  onAnswered,
  onSignInAgain,
}) => {
  const { approve, disconnect } = useMcpConnections({ enabled: false, messages: MESSAGES });
  const [busy, setBusy] = useState<"approve" | "refuse" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = app.clientName ?? COPY.unnamed;

  const answer = async (kind: "approve" | "refuse") => {
    if (busy) {
      return;
    }
    setBusy(kind);
    setError(null);
    try {
      await (kind === "approve" ? approve(app.id) : disconnect(app.id));
      onOpenChange(false);
      onAnswered();
    } catch (error_) {
      setError(
        isRecentLoginRequired(error_)
          ? RECENT_LOGIN_MESSAGE
          : error_ instanceof Error
            ? error_.message
            : COPY.failed,
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className={waitingApp()}>
        <p className={waitingLine()}>{COPY.asked(name)}</p>
        <Button
          data-testid="ai-set-up-review-app"
          id="ai-set-up-review-app"
          onClick={() => onOpenChange(true)}
          size="sm"
          type="button"
        >
          {COPY.look}
        </Button>
      </div>
      <Dialog
        description={COPY.line(name)}
        footer={
          <>
            <Button
              data-testid="ai-set-up-not-me"
              disabled={busy === "approve"}
              id="ai-set-up-not-me"
              onClick={() => void answer("refuse")}
              pending={busy === "refuse"}
              type="button"
              variant="outline"
            >
              {COPY.notMe}
            </Button>
            <Button
              data-testid="ai-set-up-approve"
              disabled={busy === "refuse"}
              id="ai-set-up-approve"
              onClick={() => void answer("approve")}
              pending={busy === "approve"}
              type="button"
            >
              {COPY.approve}
            </Button>
          </>
        }
        id="ai-set-up-approve-app"
        onOpenChange={(open) => {
          if (busy === null) {
            onOpenChange(open);
          }
        }}
        open={isOpen}
        returnFocusTo={() => document.getElementById("ai-set-up-title")}
        title={COPY.title(name)}
      >
        <div className={approveBody()}>
          <p className={signedInLine()}>
            {COPY.signedIn(formatConnectedAppTime(app.createdAt))}
            {isOneOfSeveral ? ` ${COPY.several}` : null}
          </p>
          <ul className={tickList()}>
            <TickLine>
              <strong>{COPY.read}</strong> {dataSets.map((set) => AI_DATA_SET_NAME[set]).join(", ")}
            </TickLine>
            {sharesDetails ? <TickLine>{CONNECTED_APPS.approveDetails}</TickLine> : null}
            <TickLine>
              <strong>{COPY.propose}</strong> {COPY.proposeLine}
            </TickLine>
          </ul>
          <p className={smallPrint()}>{COPY.note(name)}</p>
          {isConnectedToo ? <p className={smallPrint()}>{COPY.disconnectsAll(name)}</p> : null}
          {error ? (
            <InlineAlert
              action={
                error === RECENT_LOGIN_MESSAGE ? (
                  <SignInAgainButton onCleared={onSignInAgain} returnPath={AI_SET_UP_PATH} />
                ) : undefined
              }
              tone="danger"
            >
              {error}
            </InlineAlert>
          ) : null}
        </div>
      </Dialog>
    </>
  );
};
