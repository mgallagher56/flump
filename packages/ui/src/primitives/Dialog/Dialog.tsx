import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { Icon } from "../Icon/Icon";
import { visuallyHiddenRecipe } from "../VisuallyHidden/VisuallyHidden.styles";
import {
  dialogCloseRecipe,
  dialogContentRecipe,
  dialogDescriptionRecipe,
  dialogFooterRecipe,
  dialogHeaderRecipe,
  dialogOverlayRecipe,
  dialogTitleRecipe,
} from "./Dialog.styles";
import { useDialogFocusReturn } from "./useDialogFocusReturn";
import { useVisualViewportInset } from "./useVisualViewportInset";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Required: every dialog is named (J-04). Plain sentence case. */
  title: string;
  /** Keep the title for assistive tech but do not draw it. Use sparingly. */
  hideTitle?: boolean;
  description?: string;
  children: ReactNode;
  /**
   * Action row, primary action last. Right-aligned from `sm` up; stacked full width on a phone
   * with the primary action on top.
   */
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Accessible name for the close button. */
  closeLabel?: string;
  /**
   * The control focus returns to on close when the dialog opened with nothing focused (for
   * example from a URL). Without it focus would fall to the page body.
   */
  returnFocusTo?: () => HTMLElement | null;
  /** Stable id for the dialog content (also set as data-testid). */
  id?: string;
  className?: string;
}

/**
 * Modal dialog on Radix: role="dialog", aria-modal, labelled by its title, Escape and
 * overlay click dismiss, focus trapped while open and restored to the trigger on close.
 * Rendered in a portal so ancestor transforms cannot trap `position: fixed`.
 */
export const Dialog: FC<DialogProps> = ({
  open,
  onOpenChange,
  title,
  hideTitle = false,
  description,
  children,
  footer,
  size = "md",
  closeLabel = "Close",
  id,
  className,
  returnFocusTo,
}) => {
  // Controlled dialogs have no Radix Trigger, so remember what had focus and restore it on close.
  const focusReturn = useDialogFocusReturn(returnFocusTo);
  // Sit on top of the on-screen keyboard instead of under it (see the hook).
  useVisualViewportInset(open);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={dialogOverlayRecipe()}>
          <RadixDialog.Content
            id={id}
            data-testid={id}
            // The web app rounds all four corners (app-look.css, spec 2.9).
            data-dialog=""
            aria-modal="true"
            {...focusReturn}
            {...(description ? {} : { "aria-describedby": undefined })}
            className={cx(dialogContentRecipe({ size }), className)}
          >
            <div className={dialogHeaderRecipe()}>
              <div>
                <RadixDialog.Title
                  className={hideTitle ? visuallyHiddenRecipe() : dialogTitleRecipe()}
                >
                  {title}
                </RadixDialog.Title>
                {description ? (
                  <RadixDialog.Description className={dialogDescriptionRecipe()}>
                    {description}
                  </RadixDialog.Description>
                ) : null}
              </div>
              <RadixDialog.Close asChild>
                <button type="button" aria-label={closeLabel} className={dialogCloseRecipe()}>
                  <Icon icon={X} size="sm" />
                </button>
              </RadixDialog.Close>
            </div>
            {children}
            {footer ? <div className={dialogFooterRecipe()}>{footer}</div> : null}
          </RadixDialog.Content>
        </RadixDialog.Overlay>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
};

export default Dialog;
