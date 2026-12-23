import { LOCKED } from "@flump/copy/accountData";
import { Button } from "../../components/Button/Button";
import { FlumpLogo } from "../../components/FlumpLogo/FlumpLogo";
import { Screen } from "../../components/Screen/Screen";
import { SIGN_OUT } from "../../copy/auth";
import { StatusMessage } from "../StatusMessage/StatusMessage";

export interface LockedProps {
  /** `checking`: the phone is still being asked on a cold start, so the cover shows with no words. */
  phase: "checking" | "locked" | "noScreenLock";
  onUnlock: () => void;
  /** Asks first (SessionGate's confirmation). */
  onSignOut: () => void;
}

/**
 * The cover while the app is locked (E12 S9): in place of the signed-in shell, on a cold start, after
 * 60 seconds away and in the app switcher. It shows no figures. A phone with no screen lock has
 * nothing to confirm with, so it asks for one to be set, then Try again.
 */
export function Locked({ phase, onUnlock, onSignOut }: LockedProps) {
  if (phase === "checking") {
    return (
      <Screen centred scroll={false} testID="locked">
        <FlumpLogo size="md" />
      </Screen>
    );
  }
  const noScreenLock = phase === "noScreenLock";
  return (
    <StatusMessage
      heading={noScreenLock ? LOCKED.noScreenLockHeading : LOCKED.heading}
      body={noScreenLock ? LOCKED.noScreenLock : LOCKED.body}
    >
      <Button
        label={noScreenLock ? LOCKED.tryAgain : LOCKED.unlock}
        size="lg"
        testID="locked-unlock"
        onPress={onUnlock}
      />
      <Button label={SIGN_OUT} variant="secondary" testID="locked-sign-out" onPress={onSignOut} />
    </StatusMessage>
  );
}
