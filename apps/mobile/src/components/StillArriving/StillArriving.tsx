import { STILL_ARRIVING } from "@flump/copy/importReview";
import { Button } from "../Button/Button";
import { InlineAlert } from "../InlineAlert/InlineAlert";

export interface StillArrivingProps {
  checking: boolean;
  onCheck: () => void;
}

/** An app is still sending this import: why it cannot be saved yet, and a way to look again. */
export function StillArriving({ checking, onCheck }: StillArrivingProps) {
  return (
    <>
      <InlineAlert
        tone="info"
        message={`${STILL_ARRIVING.title}. ${STILL_ARRIVING.body}`}
        haptic={false}
        testID="import-arriving"
      />
      <Button
        label={checking ? STILL_ARRIVING.checking : STILL_ARRIVING.checkAgain}
        variant="outline"
        pending={checking}
        disabled={checking}
        testID="import-check-again"
        onPress={onCheck}
      />
    </>
  );
}
