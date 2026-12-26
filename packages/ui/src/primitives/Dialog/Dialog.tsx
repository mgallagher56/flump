import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { FormActions } from "../FormActions/FormActions";
import { Icon } from "../Icon/Icon";
import { visuallyHiddenRecipe } from "../VisuallyHidden/VisuallyHidden.styles";
import {
  dialogCloseRecipe,
  dialogContentRecipe,
  dialogDescriptionRecipe,
  dialogHeaderRecipe,
  dialogOverlayRecipe,
  dialogTitleRecipe,
} from "./Dialog.styles";
import { withDialogStandIn } from "./DialogStandIn";
import { focusWithoutJump, useDialogFocusReturn } from "./useDialogFocusReturn";
import { useVisualViewportInset } from "./useVisualViewportInset";

export interface DialogProps {
  /** It only shows things, so it still opens where a `DialogStandInContext` stands in for forms. */
  readOnly?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Required: every dialog is named (J-04). Plain sentence case. */
  title: string;
  /** Keep the title for assistive tech but do not draw it. Use sparingly. */
  hideTitle?: boolean;
  description?: string;
  /**
   * Drawn at the start of the header row, level with the close button, such as a chip naming the
   * page (PageHelp). Usually with `hideTitle`, so the row holds this and the close button alone.
   */
  headerStart?: ReactNode;
  children: ReactNode;
  /**
   * Action row (`FormActions`), primary action last. Right-aligned from `sm` up; stacked full width
   * on a phone with the primary action on top. A form whose buttons sit inside the `<form>` ends
   * with `FormActions` there instead. Either way the row stays in view while the rest scrolls.
   * Cancel is `variant="ghost"`; the primary is never greyed for a missing answer: pressing it
   * says what is missing.
   */
  footer?: ReactNode;
  /**
   * An action kept apart from `footer`, such as a `dangerSubtle` delete: at the start of the row
   * from `sm`, at the foot of the stack on a phone. Shown only with a `footer`.
   */
  footerLeading?: ReactNode;
  /**
   * `screen` fills the window, and is a large centred window on a very large screen. Its title row
   * keeps to 1056px and centred; give the children the same width.
   */
  size?: "sm" | "md" | "lg" | "xl" | "screen";
  /** Accessible name for the close button. */
  closeLabel?: string;
  /**
   * The control focus returns to on close when the dialog opened with nothing focused (for
   * example from a URL). Without it focus would fall to the page body.
   */
  returnFocusTo?: () => HTMLElement | null;
  /**
   * The control focus starts on as the dialog opens, such as a form's first field. Without it (or
   * when it gives null) focus starts on the first control, as Radix does.
   */
  initialFocus?: () => HTMLElement | null;
  /** Stable id for the dialog content (also set as data-testid). */
  id?: string;
  className?: string;
}

/**
 * Modal dialog on Radix: role="dialog", aria-modal, labelled by its title, Escape and
 * overlay click dismiss, focus trapped while open and restored to the trigger on close.
 * Rendered in a portal so ancestor transforms cannot trap `position: fixed`.
 */
const DialogWindow: FC<DialogProps> = ({
  open,
  onOpenChange,
  title,
  hideTitle = false,
  description,
  headerStart,
  children,
  footer,
  footerLeading,
  size = "md",
  closeLabel = "Close",
  id,
  className,
  returnFocusTo,
  initialFocus,
}) => {
  // Controlled dialogs have no Radix Trigger, so remember what had focus and restore it on close.
  const focusReturn = useDialogFocusReturn(returnFocusTo);
  const screen = size === "screen" ? size : undefined;
  // Sit on top of the on-screen keyboard instead of under it (see the hook).
  useVisualViewportInset(open);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={dialogOverlayRecipe({ size: screen })}>
          <RadixDialog.Content
            id={id}
            data-testid={id}
            // The web app rounds all four corners (app-look.css, spec 2.9).
            data-dialog=""
            aria-modal="true"
            {...focusReturn}
            onOpenAutoFocus={(event) => {
              focusReturn.onOpenAutoFocus();
              const target = initialFocus?.();
              if (target) {
                event.preventDefault();
                focusWithoutJump(target);
              }
            }}
            {...(description ? {} : { "aria-describedby": undefined })}
            className={cx(dialogContentRecipe({ size }), className)}
          >
            <div className={dialogHeaderRecipe({ size: screen })}>
              <div>
                <RadixDialog.Title
                  className={
                    hideTitle ? visuallyHiddenRecipe() : dialogTitleRecipe({ size: screen })
                  }
                >
                  {title}
                </RadixDialog.Title>
                {headerStart}
              </div>
              <RadixDialog.Close asChild>
                <button type="button" aria-label={closeLabel} className={dialogCloseRecipe()}>
                  <Icon icon={X} size="lg" />
                </button>
              </RadixDialog.Close>
            </div>
            {description ? (
              <RadixDialog.Description className={dialogDescriptionRecipe()}>
                {description}
              </RadixDialog.Description>
            ) : null}
            {children}
            {footer ? <FormActions leading={footerLeading}>{footer}</FormActions> : null}
          </RadixDialog.Content>
        </RadixDialog.Overlay>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
};

export const Dialog = withDialogStandIn(DialogWindow);

export default Dialog;
