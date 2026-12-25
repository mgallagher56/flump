import { BUDGET_PICKS } from "@flump/copy/budget";
import { Button, Dialog, InlineAlert } from "@repo/ui";
import type { FC } from "react";
import { leaveBody } from "./LeaveBudgetStepsDialog.styles";

export const LEAVE_STEPS_COPY = {
  title: "Save what you typed?",
  description: "Some of what you typed is not saved yet.",
  stay: "Stay",
  discard: "Leave without saving",
  save: "Save and leave",
  saving: "Saving…",
  failed:
    "Some of what you typed did not save. It is still here, so try again or leave without saving.",
} as const;

const TICKS_COPY = {
  title: BUDGET_PICKS.leaveTitle,
  description: BUDGET_PICKS.leaveBody,
  discard: BUDGET_PICKS.leave,
  save: BUDGET_PICKS.addAndLeave,
  failed: BUDGET_PICKS.addFailed,
} as const;

export interface LeaveBudgetStepsDialogProps {
  open: boolean;
  /** True while "Save and leave" saves: every choice waits for it. */
  saving: boolean;
  /** The last "Save and leave" failed; the dialog stays open to try again. */
  failed: boolean;
  /** Only ticks in the list of common costs are unsaved, and nothing typed. */
  ticksOnly?: boolean;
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
  ticksOnly = false,
  onStay,
  onDiscard,
  onSave,
}) => {
  const words = ticksOnly ? { ...LEAVE_STEPS_COPY, ...TICKS_COPY } : LEAVE_STEPS_COPY;
  return (
    <Dialog
      description={words.description}
      footer={
        <>
          <Button
            data-testid="leave-steps-stay"
            id="leave-steps-stay"
            disabled={saving}
            type="button"
            variant="ghost"
            onClick={onStay}
          >
            {words.stay}
          </Button>
          <Button
            data-testid="leave-steps-discard"
            id="leave-steps-discard"
            disabled={saving}
            type="button"
            variant="outline"
            onClick={onDiscard}
          >
            {words.discard}
          </Button>
          <Button
            data-testid="leave-steps-save"
            id="leave-steps-save"
            disabled={saving}
            type="button"
            onClick={onSave}
          >
            {saving ? words.saving : words.save}
          </Button>
        </>
      }
      id="leave-budget-steps-dialog"
      open={open}
      // lg: the three choices fit on one line without wrapping inside the buttons (at md, 480px,
      // "Leave without saving" and "Save and leave" each broke onto two lines).
      size="lg"
      title={words.title}
      onOpenChange={(next) => {
        if (!next && !saving) {
          onStay();
        }
      }}
    >
      {failed ? (
        <div className={leaveBody()}>
          <InlineAlert tone="danger">{words.failed}</InlineAlert>
        </div>
      ) : null}
    </Dialog>
  );
};
