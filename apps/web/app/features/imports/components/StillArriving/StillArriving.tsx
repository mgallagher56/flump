import { STILL_ARRIVING } from "@flump/copy/importReview";
import { Button, InlineAlert } from "@repo/ui";
import type { FC } from "react";

export interface StillArrivingProps {
  checking: boolean;
  onCheck: () => void;
}

/** An app is still sending this import: why it cannot be saved yet, and a way to look again. */
export const StillArriving: FC<StillArrivingProps> = ({ checking, onCheck }) => (
  <InlineAlert
    action={
      <Button
        data-testid="import-check-again"
        id="import-check-again"
        onClick={onCheck}
        pending={checking}
        size="sm"
        type="button"
        variant="outline"
      >
        {checking ? STILL_ARRIVING.checking : STILL_ARRIVING.checkAgain}
      </Button>
    }
    data-testid="import-arriving"
    id="import-arriving"
    title={STILL_ARRIVING.title}
    tone="info"
  >
    {STILL_ARRIVING.body}
  </InlineAlert>
);
