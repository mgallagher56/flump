import {
  codeSentTo,
  EMAIL_CHANGE as COPY,
  emailChangeError,
  looksLikeEmail,
} from "@flump/copy/emailChange";
import {
  Button,
  controlProps,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
  TextInput,
} from "@repo/ui";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { FC, FormEvent } from "react";
import { useFetcher } from "react-router";
import { SignInAgainButton } from "~/features/settings/components/SignInAgainButton/SignInAgainButton";
import {
  CONFIRM_EMAIL_CHANGE_INTENT,
  START_EMAIL_CHANGE_INTENT,
} from "~/features/settings/emailChange";
import type { EmailChangeActionData } from "~/features/settings/emailChange";
import { PROFILE_PATH } from "~/features/sign-in/returnPaths";
import { useFormCheck } from "~/hooks/useFormCheck";
import { changeForm, note } from "./EmailChangeDialog.styles";

export interface EmailChangeDialogProps {
  open: boolean;
  /** A new key starts again from the first step. */
  formKey: string;
  onCancel: () => void;
  /** The change is made. The page's loader then brings the new address. */
  onChanged: () => void;
}

/** One request for each opening, seen by the dialog around the form too. */
const useEmailChangeFetcher = (requestKey: string) =>
  useFetcher<EmailChangeActionData>({ key: requestKey });

/**
 * Changes the email the person signs in with, in two steps: the new address, then the code sent to
 * it. Nothing changes until the code is confirmed, so it can be closed at either step, but not while
 * an answer is on its way, which would then be lost.
 */
export const EmailChangeDialog: FC<EmailChangeDialogProps> = ({
  open,
  formKey,
  onCancel,
  onChanged,
}) => {
  // Fetcher keys are shared by the whole app, so a dialog mounted again must not find an old request.
  const requestKey = `email-change-${useId()}-${formKey}`;
  const { state } = useEmailChangeFetcher(requestKey);
  return (
    <Dialog
      id="email-change"
      open={open}
      size="sm"
      title={COPY.title}
      onOpenChange={(next) => {
        if (!next && state === "idle") {
          onCancel();
        }
      }}
    >
      <EmailChangeForm
        key={requestKey}
        requestKey={requestKey}
        onCancel={onCancel}
        onChanged={onChanged}
      />
    </Dialog>
  );
};

interface EmailChangeFormProps extends Pick<EmailChangeDialogProps, "onCancel" | "onChanged"> {
  requestKey: string;
}

const EmailChangeForm: FC<EmailChangeFormProps> = ({ requestKey, onCancel, onChanged }) => {
  const fetcher = useEmailChangeFetcher(requestKey);
  const pending = fetcher.state !== "idle";
  const answer = fetcher.data;

  const [address, setAddress] = useState("");
  /** Where the code went: the address last sent. */
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const { formRef, check, shown, reset } = useFormCheck();

  /** The answer "Use another address" left behind. It no longer counts. */
  const [left, setLeft] = useState<EmailChangeActionData | undefined>(undefined);
  const current = answer === left ? undefined : answer;
  const step = current && (current.ok || current.step === "confirm") ? "confirm" : "start";
  const problem = !pending && current?.ok === false ? current.problem : null;

  // Told once for each change: the parent's function can change between renders.
  const told = useRef<EmailChangeActionData | undefined>(undefined);
  useEffect(() => {
    if (answer?.ok && answer.step === "confirm" && answer !== told.current) {
      told.current = answer;
      onChanged();
    }
  }, [answer, onChanged]);

  // A new step's box takes the focus as it is shown, so the code can be typed or pasted straight
  // away. A plain effect can run after the box is on screen, and early typing would be lost.
  const addressRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const shownStep = useRef(step);
  useLayoutEffect(() => {
    if (step !== shownStep.current) {
      shownStep.current = step;
      (step === "confirm" ? codeRef : addressRef).current?.focus();
    }
  }, [step]);
  const sentToId = useId();

  // `pending` is a render behind, so a second quick press would send the step twice.
  const sending = useRef(false);
  useEffect(() => {
    if (!pending) {
      sending.current = false;
    }
  }, [pending, answer]);
  const send = (fields: Record<"intent", string> & ({ newEmail: string } | { code: string })) => {
    sending.current = true;
    void fetcher.submit(fields, { method: "post", action: PROFILE_PATH });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    check();
    if (sending.current) {
      return;
    }
    if (step === "start" && looksLikeEmail(address)) {
      setSentTo(address.trim());
      reset();
      send({ intent: START_EMAIL_CHANGE_INTENT, newEmail: address.trim() });
    } else if (step === "confirm" && code.trim()) {
      send({ intent: CONFIRM_EMAIL_CHANGE_INTENT, code: code.trim() });
    }
  };

  return (
    <form noValidate ref={formRef} className={changeForm()} onSubmit={submit}>
      {step === "start" ? (
        <>
          <FormField
            required
            error={shown(looksLikeEmail(address) ? undefined : COPY.newEmailInvalid)}
            hint={COPY.newEmailHint}
            id="new-email-field"
            label={COPY.newEmail}
          >
            {(field) => (
              <TextInput
                {...controlProps(field)}
                ref={addressRef}
                autoComplete="email"
                maxLength={254}
                type="email"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            )}
          </FormField>
          <p className={note()}>{COPY.signInNote}</p>
        </>
      ) : (
        <>
          <p className={note()} id={sentToId}>
            {codeSentTo(sentTo)}
          </p>
          <FormField
            required
            error={shown(code.trim() ? undefined : COPY.codeMissing)}
            hint={COPY.codeHint}
            id="email-code-field"
            label={COPY.code}
          >
            {(field) => (
              <TextInput
                {...controlProps(field)}
                ref={codeRef}
                // The focus lands here, so the box also says where the code went.
                aria-describedby={[sentToId, field.describedBy].filter(Boolean).join(" ")}
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={64}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            )}
          </FormField>
        </>
      )}
      {problem ? <InlineAlert tone="danger">{emailChangeError(step, problem)}</InlineAlert> : null}
      {problem === "recentLogin" ? <SignInAgainButton returnPath={PROFILE_PATH} /> : null}
      <FormActions>
        {step === "start" ? (
          <Button key="cancel" disabled={pending} type="button" variant="ghost" onClick={onCancel}>
            {COPY.cancel}
          </Button>
        ) : (
          <Button
            key="start-again"
            disabled={pending}
            type="button"
            variant="ghost"
            onClick={() => {
              setLeft(answer);
              setCode("");
              reset();
            }}
          >
            {COPY.startAgain}
          </Button>
        )}
        <Button pending={pending} type="submit">
          {step === "start" ? COPY.send : COPY.confirm}
        </Button>
      </FormActions>
    </form>
  );
};
