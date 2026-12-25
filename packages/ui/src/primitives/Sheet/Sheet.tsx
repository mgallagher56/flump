import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { FC, ReactNode } from "react";
import { cx } from "../../../styled-system/css";
import { withDialogStandIn } from "../Dialog/DialogStandIn";
import { useDialogFocusReturn } from "../Dialog/useDialogFocusReturn";
import { useVisualViewportInset } from "../Dialog/useVisualViewportInset";
import { Icon } from "../Icon/Icon";
import { visuallyHiddenRecipe } from "../VisuallyHidden/VisuallyHidden.styles";
import {
  sheetBodyRecipe,
  sheetCloseRecipe,
  sheetContentRecipe,
  sheetDescriptionRecipe,
  sheetFooterRecipe,
  sheetHeaderRecipe,
  sheetOverlayRecipe,
  sheetTitleRecipe,
} from "./Sheet.styles";

export interface SheetProps {
  /** It only shows things, so it still opens where a `DialogStandInContext` stands in for forms. */
  readOnly?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Required: every sheet is named (J-04). Plain sentence case. */
  title: string;
  /** Keep the title for assistive tech but do not draw it. */
  hideTitle?: boolean;
  description?: string;
  children: ReactNode;
  /** Action row, primary last. Stacked full width on a phone. */
  footer?: ReactNode;
  /**
   * `bottom` (default): a bottom sheet at every width (centred from `md`).
   * `right`: a bottom sheet under `md`, a side sheet from `md` up.
   */
  side?: "bottom" | "right";
  /** Accessible name for the close button. */
  closeLabel?: string;
  /**
   * The control focus returns to on close when the dialog opened with nothing focused (for
   * example from a URL). Without it focus would fall to the page body.
   */
  returnFocusTo?: () => HTMLElement | null;
  /** Stable id for the sheet content (also set as data-testid). */
  id?: string;
  className?: string;
}

/**
 * Sheet on Radix Dialog (role="dialog", aria-modal, labelled by its title, Escape and scrim
 * dismiss, focus trapped and restored). Slides up from the bottom under `md`, sized to its content, with
 * safe-area inset padding and an internally scrolling body (no grab handle: it would do nothing). Shape-compatible with
 * SimulatorSplitLayout's `renderControlsContainer({ open, onOpenChange, id, label, children })`:
 * `<Sheet open onOpenChange id title={label}>{children}</Sheet>`.
 */
const SheetWindow: FC<SheetProps> = ({
  open,
  onOpenChange,
  title,
  hideTitle = false,
  description,
  children,
  footer,
  side = "bottom",
  closeLabel = "Close",
  id,
  className,
  returnFocusTo,
}) => {
  const focusReturn = useDialogFocusReturn(returnFocusTo);
  // Sit on top of the on-screen keyboard instead of under it (see the hook).
  useVisualViewportInset(open);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={sheetOverlayRecipe()} />
        <RadixDialog.Content
          id={id}
          data-testid={id}
          // Names the surface, so a caller that swaps a Dialog for a Sheet can tell them apart.
          data-sheet-side={side}
          aria-modal="true"
          {...focusReturn}
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cx(sheetContentRecipe({ side }), className)}
        >
          <div className={sheetHeaderRecipe()}>
            <div>
              <RadixDialog.Title
                className={hideTitle ? visuallyHiddenRecipe() : sheetTitleRecipe()}
              >
                {title}
              </RadixDialog.Title>
              {description ? (
                <RadixDialog.Description className={sheetDescriptionRecipe()}>
                  {description}
                </RadixDialog.Description>
              ) : null}
            </div>
            <RadixDialog.Close asChild>
              <button type="button" aria-label={closeLabel} className={sheetCloseRecipe()}>
                <Icon icon={X} size="lg" />
              </button>
            </RadixDialog.Close>
          </div>
          <div className={sheetBodyRecipe({ side })}>{children}</div>
          {footer ? <div className={sheetFooterRecipe()}>{footer}</div> : null}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
};

export const Sheet = withDialogStandIn(SheetWindow);

export default Sheet;
