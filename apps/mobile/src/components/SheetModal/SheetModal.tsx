import { useCallback, useContext, useState } from "react";
import { Platform } from "react-native";
import { DISCARD } from "../../copy/forms";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { SheetEditContext } from "./sheetEdit";
import type { MarkSheetEdited } from "./sheetEdit";
import { SheetWindow } from "./SheetWindow";
import type { SheetWindowProps } from "./SheetWindow";

export type SheetModalProps = SheetWindowProps & {
  /** While a step of the form is open: goes back to the form in place of closing the sheet. */
  onStepBack?: () => void;
  /** Which form the sheet holds. Another one in its place starts clean. */
  form?: unknown;
  /** Every change in the sheet is saved as it is made, so closing it never loses anything typed. */
  savesAsYouGo?: boolean;
};

/**
 * A sheet over the page (`SheetWindow`), which never loses what was typed in it to a slip.
 *
 * On iOS the sheet follows a finger that pulls it down and closes when let go, by the platform's
 * own gesture (Marc, 22 Dec 2026; STYLE-GUIDE 11.1). Once something in it is typed or chosen
 * (`useMarkSheetEdited`) the pull springs back instead. iOS asks to close even for a pull it held
 * back, so that ask is not passed on. On Android, Back and the swipe from the edge ask first
 * whether to discard it (Marc, 24 Dec 2026), in a step of a form as in the form. On both, the form's own Cancel closes it at once.
 *
 * A sheet that saves each change as it is made (`savesAsYouGo`) has nothing to lose, so it always
 * follows the pull and closes on Back.
 *
 * A link or a reminder that opens a page closes the sheets over it first (`closeOpenSheets`), by
 * the same rule: one with something typed or chosen in it stays, and the page opens once the person
 * is done with it. `onLinkClose` is for a sheet whose
 * `onRequestClose` does more or less than close it.
 */
export function SheetModal({
  children,
  visible,
  onRequestClose,
  onLinkClose = onRequestClose,
  onStepBack,
  form,
  savesAsYouGo = false,
  ...props
}: SheetModalProps) {
  const markOuter = useContext(SheetEditContext);
  const [changed, setChanged] = useState<{
    form: unknown;
    own: boolean;
    step?: () => void;
  } | null>(null);
  const [asking, setAsking] = useState(false);
  // Each opening starts clean.
  if (changed && !visible) {
    setChanged(null);
  }
  const sameForm = changed !== null && Object.is(changed.form, form);
  const ownEdited = sameForm && changed.own;
  const stepEdited = sameForm && onStepBack !== undefined && changed.step === onStepBack;
  const edited = ownEdited || stepEdited;
  // Nothing left to ask: the form was sent while the question was up, or another took its place.
  if (asking && !(edited && onRequestClose)) {
    setAsking(false);
  }
  // A list opened from a form is a sheet on a sheet: a choice in it edits the form too.
  const markEdited = useCallback<MarkSheetEdited>(
    (what) => {
      if (savesAsYouGo) {
        return;
      }
      const own = onStepBack === undefined || what?.stepKept === true;
      if (own ? !ownEdited : !stepEdited) {
        setChanged({ form, own: own || ownEdited, step: own ? undefined : onStepBack });
      }
      markOuter();
    },
    [ownEdited, stepEdited, form, onStepBack, markOuter, savesAsYouGo],
  );
  const held = edited && Platform.OS === "ios";
  const leave = onStepBack ?? onRequestClose;
  const requestClose = () => {
    if (onStepBack ? stepEdited : edited) {
      setAsking(true);
    } else {
      leave?.();
    }
  };
  return (
    <SheetWindow
      {...props}
      visible={visible}
      onRequestClose={held || !onRequestClose ? undefined : requestClose}
      onLinkClose={edited ? undefined : onLinkClose}
    >
      <SheetEditContext.Provider value={markEdited}>{children}</SheetEditContext.Provider>
      <ConfirmDialog
        visible={asking && edited}
        title={DISCARD.title}
        message={DISCARD.message}
        confirmLabel={DISCARD.confirm}
        cancelLabel={DISCARD.cancel}
        onConfirm={() => {
          setAsking(false);
          leave?.();
        }}
        onCancel={() => setAsking(false)}
      />
    </SheetWindow>
  );
}
