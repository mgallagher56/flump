import { createContext, useContext } from "react";
import type { ComponentType, FC } from "react";

export interface DialogStandInProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusTo?: () => HTMLElement | null;
}

/**
 * What every `Dialog`, `Sheet` and `ConfirmDialog` opens in its own place, for an app shown where
 * nothing can be saved. One that only shows things says so with `readOnly` and opens as usual. Null,
 * the default, changes nothing.
 */
export const DialogStandInContext = createContext<ComponentType<DialogStandInProps> | null>(null);

/** The window as given, unless a `DialogStandInContext` stands in for it. */
export function withDialogStandIn<Props extends DialogStandInProps & { readOnly?: boolean }>(
  Window: FC<Props>,
): FC<Props> {
  return (props) => {
    const StandIn = useContext(DialogStandInContext);
    return StandIn && !props.readOnly ? (
      <StandIn
        open={props.open}
        returnFocusTo={props.returnFocusTo}
        onOpenChange={props.onOpenChange}
      />
    ) : (
      <Window {...props} />
    );
  };
}
