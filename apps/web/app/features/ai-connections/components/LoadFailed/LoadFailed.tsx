import { Button } from "@repo/ui";
import type { FC } from "react";
import { loadFailed, messageText } from "./LoadFailed.styles";

export interface LoadFailedProps {
  message: string;
  retryLabel: string;
  onRetry?: () => void;
  id: string;
}

/** A list on Connect AI that could not be read, in place of saying there is nothing in it. */
export const LoadFailed: FC<LoadFailedProps> = ({ message, retryLabel, onRetry, id }) => (
  <div className={loadFailed()} data-testid={id} id={id} role="alert">
    <p className={messageText()}>{message}</p>
    <Button size="sm" type="button" variant="outline" onClick={onRetry}>
      {retryLabel}
    </Button>
  </div>
);
