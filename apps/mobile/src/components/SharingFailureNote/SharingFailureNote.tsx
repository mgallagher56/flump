import { WEB_DELETE } from "@flump/copy/accountData";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { HOUSEHOLD_SHARING } from "@flump/copy/household";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { View } from "react-native";
import type { SharingFailure } from "../../data/household";
import { focusScreenReader } from "../../device/focusScreenReader";
import { signInAgainProblem, useSignInAgain } from "../../features/account-data/useSignInAgain";
import { useShowAnswerInPage } from "../../navigation/showInPage";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { createStyles } from "./SharingFailureNote.styles";

export interface SharingFailureNoteProps {
  failure: SharingFailure;
  testID: string;
  signedInAgain?: string;
}

/** In place of the button just pressed, so it takes the screen reader's focus too. */
function SignedInAgain({ message, testID }: { message: string; testID: string }) {
  const note = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => focusScreenReader(note.current), []);
  return <InlineAlert ref={note} announce={false} message={message} tone="info" testID={testID} />;
}

/**
 * Why a sharing switch did not change, beside that switch. Starting to share needs a sign-in from
 * the last 15 minutes, so that refusal comes with "Sign in again". Signing in shares nothing: the
 * person makes the choice again.
 *
 * It can land under the screen's edge, where a refused switch looks as if the press did nothing, so
 * the page brings each new message into view, its button included.
 */
export function SharingFailureNote({
  failure,
  testID,
  signedInAgain = HOUSEHOLD_SHARING.signedInAgain,
}: SharingFailureNoteProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { pending, signInAgain } = useSignInAgain();
  const [confirmed, setConfirmed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const refusal =
    failure === "signInAgain" ? (problem ?? RECENT_LOGIN) : HOUSEHOLD_SHARING[failure];
  const signedIn = failure === "signInAgain" && confirmed;
  const note = useShowAnswerInPage(signedIn ? signedInAgain : refusal);
  const again = async () => {
    const result = await signInAgain();
    if (result) {
      setConfirmed(result === "confirmed");
      setProblem((was) => signInAgainProblem(result) ?? was);
    }
  };
  return (
    <View ref={note} style={styles.base}>
      {signedIn ? (
        <SignedInAgain message={signedInAgain} testID={testID} />
      ) : (
        <InlineAlert message={refusal} testID={testID} />
      )}
      {failure === "signInAgain" && !confirmed ? (
        <Button
          label={WEB_DELETE.signInAgain}
          variant="secondary"
          pending={pending}
          testID={`${testID}-sign-in`}
          onPress={() => void again()}
        />
      ) : null}
    </View>
  );
}
