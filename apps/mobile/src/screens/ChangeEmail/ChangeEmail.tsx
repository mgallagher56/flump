import { WEB_DELETE } from "@flump/copy/accountData";
import {
  BACK_TO_PROFILE,
  changedTo,
  codeSentTo,
  EMAIL_CHANGE as COPY,
  looksLikeEmail,
} from "@flump/copy/emailChange";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "../../components/Button/Button";
import { FormField } from "../../components/FormField/FormField";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { Screen } from "../../components/Screen/Screen";
import { Text } from "../../components/Text/Text";
import type { TextRef } from "../../components/Text/Text";
import { TextField } from "../../components/TextField/TextField";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useEmailChange } from "../../features/account-data/useEmailChange";

export interface ChangeEmailProps {
  /** Restored offline, or the connection dropped: nothing can be sent, and the page says why. */
  offline?: boolean;
  /** Back to Profile, once the email has changed. */
  onDone: () => void;
}

/** The first line of a step the person moved to: a screen reader goes to it, from the button that left. */
function Lead({ children, moved }: { children: ReactNode; moved: boolean }) {
  const line = useRef<TextRef>(null);
  useEffect(() => {
    if (moved) {
      focusScreenReader(line.current);
    }
  }, [moved]);
  return <Text ref={line}>{children}</Text>;
}

/**
 * Changes the email the person signs in with, as web's dialog in Profile: the new address, then
 * the code sent to it. A page of its own, since the person leaves it for their mail and comes back.
 */
export function ChangeEmail({ offline = false, onDone }: ChangeEmailProps) {
  const flow = useEmailChange();
  const [address, setAddress] = useState(flow.address);
  const [code, setCode] = useState("");
  /** The errors show once the step has been sent, not while it is first typed. */
  const [tried, setTried] = useState(false);

  if (flow.stage === "done") {
    return (
      <Screen edges={["right", "left", "bottom"]} testID="change-email">
        <Lead moved>{changedTo(flow.address)}</Lead>
        <Button label={BACK_TO_PROFILE} testID="change-email-back" onPress={onDone} />
      </Screen>
    );
  }

  const atCode = flow.stage === "code";
  const valid = atCode ? code.trim() !== "" : looksLikeEmail(address);
  const submit = () => {
    if (flow.pending || offline) {
      return;
    }
    setTried(!valid);
    if (!valid) {
      return;
    }
    if (atCode) {
      flow.confirm(code.trim());
    } else {
      flow.sendCode(address.trim());
    }
  };

  return (
    <Screen edges={["right", "left", "bottom"]} testID="change-email">
      {offline ? (
        <InlineAlert tone="info" message={COPY.offline} testID="change-email-offline" />
      ) : null}
      {atCode ? (
        <>
          <Lead key="code" moved={flow.moved}>
            {codeSentTo(flow.address)}
          </Lead>
          <FormField
            label={COPY.code}
            hint={COPY.codeHint}
            error={tried && !valid ? COPY.codeMissing : undefined}
          >
            <TextField
              key="code"
              value={code}
              onChangeText={setCode}
              accessibilityLabel={COPY.code}
              autoComplete="one-time-code"
              keyboardType="number-pad"
              editable={!flow.pending}
              maxLength={64}
              testID="change-email-code"
            />
          </FormField>
        </>
      ) : (
        <>
          <Lead key="address" moved={flow.moved}>
            {COPY.signInNote}
          </Lead>
          <FormField
            label={COPY.newEmail}
            hint={COPY.newEmailHint}
            error={tried && !valid ? COPY.newEmailInvalid : undefined}
          >
            <TextField
              key="address"
              value={address}
              onChangeText={setAddress}
              onSubmitEditing={submit}
              accessibilityLabel={COPY.newEmail}
              autoComplete="email"
              autoCapitalize="none"
              keyboardType="email-address"
              editable={!flow.pending}
              maxLength={254}
              testID="change-email-address"
            />
          </FormField>
        </>
      )}
      {flow.message ? (
        <InlineAlert
          tone={flow.message.tone}
          message={flow.message.text}
          testID="change-email-message"
        />
      ) : null}
      {flow.signInAgain ? (
        <Button
          label={WEB_DELETE.signInAgain}
          variant="secondary"
          pending={flow.signInAgain.pending}
          testID="change-email-sign-in"
          onPress={flow.signInAgain.onPress}
        />
      ) : null}
      <Button
        label={atCode ? COPY.confirm : COPY.send}
        pending={flow.pending}
        disabled={offline}
        testID="change-email-submit"
        onPress={submit}
      />
      {atCode ? (
        <Button
          label={COPY.startAgain}
          variant="ghost"
          disabled={flow.pending}
          testID="change-email-start-again"
          onPress={() => {
            setCode("");
            setTried(false);
            flow.startAgain();
          }}
        />
      ) : null}
    </Screen>
  );
}
