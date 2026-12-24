import { AI_SET_UP } from "@flump/copy/aiSetUp";
import { Button, InlineAlert } from "@repo/ui";
import type { FC } from "react";
import { waitingLine } from "./WaitingLine.styles";

export interface WaitingLineProps {
  text: string;
  hasFailed: boolean;
  failedText?: string;
  onTryAgain: () => void;
}

export const WaitingLine: FC<WaitingLineProps> = ({
  text,
  hasFailed,
  failedText = AI_SET_UP.loadFailed,
  onTryAgain,
}) => {
  if (hasFailed) {
    return (
      <InlineAlert
        action={
          <Button onClick={onTryAgain} size="sm" type="button" variant="outline">
            {AI_SET_UP.tryAgain}
          </Button>
        }
        data-testid="ai-set-up-check-failed"
        id="ai-set-up-check-failed"
        tone="danger"
      >
        {failedText}
      </InlineAlert>
    );
  }
  const classes = waitingLine();
  return (
    <output className={classes.root} data-testid="ai-set-up-waiting" id="ai-set-up-waiting">
      <span aria-hidden="true" className={classes.dot} />
      {text}
    </output>
  );
};
