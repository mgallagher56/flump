import { Menu } from "@repo/ui";
import { useEffect, useState } from "react";
import type { FC, ReactElement } from "react";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useSpaces } from "~/hooks/useSpaces";
import { useSavedProfile } from "~/hooks/useUserProfile";
import { ADD_BUTTON_ID } from "../AddButton/addButtonId";
import { addMenuActionsFor } from "../quickActions";
import {
  buildBusinessAddMenu,
  buildQuickActionsMenu,
  useRunEntry,
} from "../QuickActionsButton/QuickActionsButton";
import { quickActionsMenu } from "../QuickActionsButton/QuickActionsButton.styles";

interface AddMenuProps {
  /** The button that opens the menu. */
  trigger: ReactElement;
  /** The button was pressed while the menu loaded, so it opens at once. */
  initiallyOpen?: boolean;
  /** The button held focus while the menu loaded: its replacement takes the focus back. */
  initiallyFocused?: boolean;
}

/**
 * The top bar's Add menu: the phone's quick actions menu without "On this page", since from md each
 * page shows its own actions on the section they act on.
 */
export const AddMenu: FC<AddMenuProps> = ({
  trigger,
  initiallyOpen = false,
  initiallyFocused = false,
}) => {
  const [open, setOpen] = useState(initiallyOpen);
  const [takesFocus] = useState(initiallyFocused && !initiallyOpen);
  useEffect(() => {
    if (takesFocus) {
      document.getElementById(ADD_BUTTON_ID)?.focus({ preventScroll: true });
    }
  }, [takesFocus]);
  const profile = useSavedProfile();
  const features = useRolloutFeatures();
  const { inBusiness } = useSpaces();
  const run = useRunEntry(ADD_BUTTON_ID);
  return (
    <Menu
      align="end"
      aria-label="Add"
      className={quickActionsMenu()}
      id="add-menu"
      items={
        inBusiness
          ? buildBusinessAddMenu([], run)
          : buildQuickActionsMenu({
              pageActions: [],
              quickActions: addMenuActionsFor(profile, features),
              run,
            })
      }
      open={open}
      onOpenChange={setOpen}
      trigger={trigger}
    />
  );
};
