import { Button, Dialog, InlineAlert } from "@repo/ui";
import type { FC } from "react";

export const LEAVE_STEPS_COPY = {
  title: "Save what you typed?",
  description: "Some of what you typed on this step is not saved yet.",
  stay: "Stay",
  discard: "Leave without saving",
  save: "Save and leave",
  saving: "Saving",
  failed: "We could not save what you typed. Try again, or leave without saving.",
} as const;

export interface LeaveBudgetStepsDialogProps {
  open: boolean;
  /** True while "Save and leave" saves: every choice waits for it. */
  saving: boolean;
  /** The last "Save and leave" failed; the dialog stays open to try again. */
  failed: boolean;
  onStay: () => void;
  onDiscard: () => void;
  onSave: () => void;
}

/**
 * Asked when someone leaves the budget steps part way with something typed but not saved (owner
 * card, 10 December 2026: ask before leaving). Escape and the close button mean Stay (the close button keeps its own name, Close, so only one control is named Stay).
 */
export const LeaveBudgetStepsDialog: FC<LeaveBudgetStepsDialogProps> = ({
  open,
  saving,
  failed,
  onStay,
  onDiscard,
  onSave,
}) => (
  <Dialog
    description={LEAVE_STEPS_COPY.description}
    footer={
      <>
        <Button
          id="leave-steps-stay"
          disabled={saving}
          type="button"
          variant="ghost"
          onClick={onStay}
        >
          {LEAVE_STEPS_COPY.stay}
        </Button>
        <Button
          id="leave-steps-discard"
          disabled={saving}
          type="button"
          variant="outline"
          onClick={onDiscard}
        >
          {LEAVE_STEPS_COPY.discard}
        </Button>
        <Button id="leave-steps-save" disabled={saving} type="button" onClick={onSave}>
          {saving ? LEAVE_STEPS_COPY.saving : LEAVE_STEPS_COPY.save}
        </Button>
      </>
    }
    id="leave-budget-steps-dialog"
    open={open}
    // lg: the three choices fit on one line without wrapping inside the buttons (at md, 480px,
    // "Leave without saving" and "Save and leave" each broke onto two lines).
    size="lg"
    title={LEAVE_STEPS_COPY.title}
    onOpenChange={(next) => {
      if (!next && !saving) {
        onStay();
      }
    }}
  >
    {failed ? <InlineAlert tone="danger">{LEAVE_STEPS_COPY.failed}</InlineAlert> : null}
  </Dialog>
);
