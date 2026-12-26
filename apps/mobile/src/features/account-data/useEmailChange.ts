import { REAUTH } from "@flump/copy/accountData";
import { EMAIL_CHANGE, emailChangeError } from "@flump/copy/emailChange";
import type { EmailChangeProblem, EmailChangeStep } from "@flump/copy/emailChange";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { ReauthResult } from "../../auth/session";
import { useSession } from "../../auth/SessionProvider";
import { queryKeys } from "../../data/queryKeys";

export interface EmailChangeFlow {
  /** `address`: where the code went, then what the person signs in with. Empty at first. */
  stage: "address" | "code" | "done";
  address: string;
  /** The person has gone from one step to another here, so a screen reader is taken to the new one. */
  moved: boolean;
  pending: boolean;
  message: { text: string; tone: "danger" | "info" } | null;
  /** "Sign in again", offered when the last sign-in is over 15 minutes old. */
  signInAgain: { onPress: () => void; pending: boolean } | null;
  sendCode: (newEmail: string) => void;
  confirm: (code: string) => void;
  /** Back to the first step, for another address or a new code. */
  startAgain: () => void;
}

/** How long a sent code is waited for, which is about how long it works. */
const CODE_KEPT_MS = 10 * 60_000;

const REAUTH_WORDS: Partial<Record<ReauthResult, string>> = {
  differentAccount: REAUTH.differentAccount,
  failed: REAUTH.failed,
  offline: REAUTH.offline,
  unavailable: REAUTH.unavailable,
};

/**
 * Changing the sign-in email, as web's dialog: a code goes to the new address, and nothing changes
 * until it is used. One request at a time (the ref, not the pending state a render behind, stops a
 * double tap sending two codes). Signing in again sends nothing: the person presses the button again.
 *
 * The address a code went to is kept in the query client, which is memory only and above the app
 * lock: the lock takes this page away while the person is in their mail, and the page then comes
 * back at the code. Signing out clears it.
 */
export function useEmailChange(): EmailChangeFlow {
  const app = useSession();
  const queryClient = useQueryClient();
  const [sentTo] = useState(() => queryClient.getQueryData<string>(queryKeys.emailChangeSentTo()));
  const [stage, setStage] = useState<EmailChangeFlow["stage"]>(sentTo ? "code" : "address");
  const [moved, setMoved] = useState(false);
  const [address, setAddress] = useState(sentTo ?? "");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<EmailChangeFlow["message"]>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [reauthPending, setReauthPending] = useState(false);
  const inFlight = useRef(false);
  const actions = app?.accountData;

  /** Sends one step and says what went wrong, or answers what came back. */
  async function send<T extends { ok: true }>(
    step: EmailChangeStep,
    request: () => Promise<T | { ok: false; problem: EmailChangeProblem }>,
  ): Promise<T | null> {
    if (inFlight.current) {
      return null;
    }
    inFlight.current = true;
    setPending(true);
    setMessage(null);
    setNeedsSignIn(false);
    const outcome = await request().catch(() => ({ ok: false, problem: "failed" }) as const);
    inFlight.current = false;
    setPending(false);
    if (outcome.ok) {
      return outcome;
    }
    setNeedsSignIn(outcome.problem === "recentLogin");
    setMessage({ text: emailChangeError(step, outcome.problem), tone: "danger" });
    if (step === "confirm" && outcome.problem === "failed") {
      // The change may have been made: Profile then shows what the server says.
      queryClient.invalidateQueries({ queryKey: queryKeys.userEmail() }).catch(() => undefined);
    }
    return null;
  }

  const moveTo = (next: EmailChangeFlow["stage"]) => {
    setStage(next);
    setMoved(true);
  };

  const forgetSentTo = () => queryClient.removeQueries({ queryKey: queryKeys.emailChangeSentTo() });

  async function sendCode(newEmail: string) {
    if (actions && (await send("start", () => actions.startEmailChange(newEmail)))) {
      const key = queryKeys.emailChangeSentTo();
      queryClient.setQueryDefaults(key, { gcTime: CODE_KEPT_MS });
      queryClient.setQueryData(key, newEmail);
      setAddress(newEmail);
      moveTo("code");
    }
  }

  async function confirm(code: string) {
    const changed = actions && (await send("confirm", () => actions.confirmEmailChange(code)));
    if (!changed) {
      return;
    }
    forgetSentTo();
    // A read already out could still bring the old address back.
    await queryClient.cancelQueries({ queryKey: queryKeys.userEmail() }).catch(() => undefined);
    queryClient.setQueryData(queryKeys.userEmail(), changed.email);
    setAddress(changed.email);
    moveTo("done");
  }

  async function signInAgain() {
    if (!app || reauthPending) {
      return;
    }
    setReauthPending(true);
    const result = await app.session
      .reauthenticate()
      .catch((): ReauthResult => "failed")
      .finally(() => setReauthPending(false));
    if (result === "confirmed") {
      setNeedsSignIn(false);
      setMessage({ text: EMAIL_CHANGE.signedInAgain, tone: "info" });
      return;
    }
    // A closed browser changes nothing, the message included.
    const text = REAUTH_WORDS[result];
    if (text) {
      setMessage({ text, tone: "danger" });
    }
  }

  return {
    stage,
    address,
    moved,
    pending,
    message,
    signInAgain: needsSignIn ? { onPress: () => void signInAgain(), pending: reauthPending } : null,
    sendCode: (newEmail) => void sendCode(newEmail),
    confirm: (code) => void confirm(code),
    startAgain: () => {
      forgetSentTo();
      moveTo("address");
      setMessage(null);
    },
  };
}
