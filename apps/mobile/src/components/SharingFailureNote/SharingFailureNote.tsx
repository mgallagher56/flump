import { WEB_DELETE } from "@flump/copy/accountData";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import { HOUSEHOLD_SHARING } from "@flump/copy/household";
import { useState } from "react";
import type { SharingFailure } from "../../data/household";
import { signInAgainProblem, useSignInAgain } from "../../features/account-data/useSignInAgain";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";

export interface SharingFailureNoteProps {
  failure: SharingFailure;
  testID: string;
}

/**
 * Why a sharing switch did not change, beside that switch. Starting to share needs a sign-in from
 * the last 15 minutes, so that refusal comes with "Sign in again". Signing in shares nothing: the
 * person makes the choice again.
 */
export function SharingFailureNote({ failure, testID }: SharingFailureNoteProps) {
  const { pending, signInAgain } = useSignInAgain();
  const [confirmed, setConfirmed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (failure !== "signInAgain") {
    return <InlineAlert message={HOUSEHOLD_SHARING[failure]} testID={testID} />;
  }
  if (confirmed) {
    return <InlineAlert message={HOUSEHOLD_SHARING.signedInAgain} tone="info" testID={testID} />;
  }
  const again = async () => {
    const result = await signInAgain();
    if (result) {
      setConfirmed(result === "confirmed");
      setProblem((was) => signInAgainProblem(result) ?? was);
    }
  };
  return (
    <>
      <InlineAlert message={problem ?? RECENT_LOGIN} testID={testID} />
      <Button
        label={WEB_DELETE.signInAgain}
        variant="secondary"
        pending={pending}
        testID={`${testID}-sign-in`}
        onPress={() => void again()}
      />
    </>
  );
}
