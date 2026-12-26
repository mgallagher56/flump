import { APP_LOCK, BIOMETRICS_OFFER } from "@flump/copy/appLock";
import type { BiometricKind } from "../../auth/biometrics";
import { useTurnOnBiometrics } from "../../auth/useTurnOnBiometrics";
import { Button } from "../../components/Button/Button";
import { SaveFailure } from "../../components/SaveFailure/SaveFailure";
import type { TextRef } from "../../components/Text/Text";
import { useFocusOnArrival } from "../../navigation/useFocusOnArrival";
import { StatusMessage } from "../StatusMessage/StatusMessage";

export interface OfferBiometricsProps {
  kind: BiometricKind;
  onAnswer: (use: boolean) => Promise<boolean>;
}

export function OfferBiometrics({ kind, onAnswer }: OfferBiometricsProps) {
  const heading = useFocusOnArrival<TextRef>();
  const { asking, hasFailed, turnOn } = useTurnOnBiometrics(() => onAnswer(true));
  return (
    <StatusMessage
      heading={BIOMETRICS_OFFER.heading(kind)}
      headingRef={heading}
      body={BIOMETRICS_OFFER.body}
      testID="offer-biometrics"
    >
      <SaveFailure message={hasFailed ? APP_LOCK.biometricsFailed : null} testID="offer-failed" />
      <Button
        label={APP_LOCK.openWithBiometrics(kind)}
        size="lg"
        pending={asking}
        testID="offer-use"
        onPress={() => void turnOn()}
      />
      <Button
        label={BIOMETRICS_OFFER.notNow}
        variant="secondary"
        disabled={asking}
        testID="offer-not-now"
        onPress={() => void onAnswer(false)}
      />
    </StatusMessage>
  );
}
