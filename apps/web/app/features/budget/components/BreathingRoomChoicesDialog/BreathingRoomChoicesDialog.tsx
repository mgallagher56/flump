import { BREATHING_ROOM_CHOICES } from "@flump/copy/budget";
import { Pencil } from "@flump/icons/web";
import { Icon, IconButton, infoTipTriggerRecipe } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useLateComponent } from "~/hooks/useLateComponent";
import type { BreathingRoomChoicesFormProps } from "../BreathingRoomChoicesForm/BreathingRoomChoicesForm";
import {
  fetchBreathingRoomChoicesForm,
  fetchedBreathingRoomChoicesForm,
} from "../BreathingRoomChoicesForm/breathingRoomChoicesFormFile";

export interface BreathingRoomChoicesDialogProps extends Omit<
  BreathingRoomChoicesFormProps,
  "open" | "onOpenChange"
> {
  onOpenFailed: (failed: boolean) => void;
}

/**
 * Breathing room's edit button (owner, 20 Dec 2026, B14): a pencil in the section's corner that
 * opens what the figure counts, each change saved in place so the figure moves without leaving
 * the page. Three groups: which spending is essential (the entries' own Essential flag, as in Edit
 * budget), which accounts it may draw on, and which income keeps coming in. By default every
 * account is ticked and no income is, the figure as it always was. The words state what each
 * choice does and never suggest which is better.
 */
export const BreathingRoomChoicesDialog: FC<BreathingRoomChoicesDialogProps> = ({
  onOpenFailed,
  ...form
}) => {
  const [open, setOpen] = useState(false);
  const {
    Late: Form,
    open: openForm,
    isSlow,
  } = useLateComponent(fetchedBreathingRoomChoicesForm, fetchBreathingRoomChoicesForm);

  return (
    <>
      <IconButton
        aria-busy={isSlow || undefined}
        aria-haspopup="dialog"
        className={infoTipTriggerRecipe()}
        data-testid="breathing-room-edit"
        id="breathing-room-edit"
        label={BREATHING_ROOM_CHOICES.title}
        onClick={() => {
          onOpenFailed(false);
          openForm(
            () => setOpen(true),
            () => onOpenFailed(true),
          );
        }}
        size="sm"
        tooltip={BREATHING_ROOM_CHOICES.title}
        variant="ghost"
      >
        <Icon icon={Pencil} size="sm" />
      </IconButton>
      {Form ? <Form {...form} open={open} onOpenChange={setOpen} /> : null}
    </>
  );
};
