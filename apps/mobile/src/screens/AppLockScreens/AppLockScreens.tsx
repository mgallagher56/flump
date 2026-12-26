import type { AppLock, AppLockPhase } from "../../auth/deviceLock";
import { useAppLockDetails } from "../../auth/useAppLock";
import { useReplacePin } from "../../features/account-data/useReplacePin";
import { LockCover } from "../LockCover/LockCover";
import { Locked } from "../Locked/Locked";
import { OfferBiometrics } from "../OfferBiometrics/OfferBiometrics";
import { SetPin } from "../SetPin/SetPin";

export interface AppLockScreensProps {
  lock: AppLock;
  phase: Exclude<AppLockPhase, "unlocked">;
  onNewPin: (isChosen: boolean) => void;
  onSignOut: () => void;
}

export function AppLockScreens({ lock, phase, onNewPin, onSignOut }: AppLockScreensProps) {
  const details = useAppLockDetails(lock);
  const { pending, problem, replacePin } = useReplacePin(lock);
  if (details === null || phase === "checking") {
    return <LockCover />;
  }
  if (phase === "setPin") {
    return (
      <SetPin
        onChosen={async (pin) => {
          onNewPin(true);
          const isSaved = await lock.choosePin(pin);
          if (!isSaved) {
            onNewPin(false);
          }
          return isSaved;
        }}
        onSignOut={onSignOut}
      />
    );
  }
  if (phase === "offerBiometrics") {
    return details.biometricKind === null ? (
      <LockCover />
    ) : (
      <OfferBiometrics kind={details.biometricKind} onAnswer={lock.answerOffer} />
    );
  }
  return (
    <Locked
      phase={phase}
      details={details}
      onPin={lock.unlockWithPin}
      onBiometrics={() => void lock.unlock()}
      onReplacePin={replacePin}
      replacing={pending}
      replaceProblem={problem}
      onSignOut={onSignOut}
    />
  );
}
