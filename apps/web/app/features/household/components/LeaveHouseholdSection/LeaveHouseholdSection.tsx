import { HOUSEHOLD_LEAVE } from "@flump/copy/household";
import { Button, ConfirmDialog } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { leaveRoot, leaveText } from "./LeaveHouseholdSection.styles";

export interface LeaveHouseholdSectionProps {
  pending: boolean;
  error: string | null;
  /** Leaves at once. No reason, approval or notice from anyone (CD6, G5). */
  onConfirm: () => void;
}

/**
 * How to leave, right under who the household is with. One check that the press was meant, then
 * the person leaves alone and at once; nobody else is asked and nobody is told.
 */
export const LeaveHouseholdSection: FC<LeaveHouseholdSectionProps> = ({
  pending,
  error,
  onConfirm,
}) => {
  const [open, setOpen] = useState(false);
  return (
    <div className={leaveRoot()} id="household-leave" data-testid="household-leave">
      <p className={leaveText()}>{HOUSEHOLD_LEAVE.line}</p>
      <div>
        <Button size="sm" type="button" variant="outline" onClick={() => setOpen(true)}>
          {HOUSEHOLD_LEAVE.button}
        </Button>
      </div>
      <ConfirmDialog
        cancelLabel={HOUSEHOLD_LEAVE.stay}
        confirmLabel={HOUSEHOLD_LEAVE.button}
        description={HOUSEHOLD_LEAVE.dialogDescription}
        error={error}
        id="household-leave-dialog"
        open={open}
        pending={pending}
        pendingLabel={HOUSEHOLD_LEAVE.leaving}
        scope="single"
        title={HOUSEHOLD_LEAVE.dialogTitle}
        onConfirm={onConfirm}
        onOpenChange={setOpen}
      />
    </div>
  );
};
