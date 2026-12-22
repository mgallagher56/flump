import { Plus } from "@flump/icons/web";
import { Button, Icon } from "@repo/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FC } from "react";
import type { AddMenu } from "../AddMenu/AddMenu";
import { addLabel, addSpot } from "./AddButton.styles";
import { ADD_BUTTON_ID } from "./addButtonId";

interface LoadedMenu {
  Menu: typeof AddMenu;
  /** The button held focus when the menu arrived. */
  focused: boolean;
}

/**
 * The top bar's Add button, signed in and from md (owner, 22 Dec 2026: "a useful feature for quick
 * adding work log items"). It opens the person's quick actions from any page. The button is in the
 * page from the first paint and its menu loads after it, as the phone plus's does (UX-GUIDELINES
 * AT9). A press before the menu arrives is remembered and opens it on arrival, and focus stays put.
 * A load that failed is tried again by the next press. Outlined, because the page's own main action
 * is the one filled button on it (UX-GUIDELINES H13).
 */
export const AddButton: FC = () => {
  const [loaded, setLoaded] = useState<LoadedMenu | null>(null);
  const [pressed, setPressed] = useState(false);

  const here = useRef(false);

  const load = useCallback(
    () =>
      import("../AddMenu/AddMenu").then(
        ({ AddMenu: Menu }) => {
          if (here.current) {
            setLoaded({ Menu, focused: document.activeElement?.id === ADD_BUTTON_ID });
          }
        },
        () => {
          // Offline, or a release replaced the file: the next press tries again, and only that
          // press opens the menu.
          if (here.current) {
            setPressed(false);
          }
        },
      ),
    [],
  );

  useEffect(() => {
    here.current = true;
    void load();
    return () => {
      here.current = false;
    };
  }, [load]);

  const press = () => {
    setPressed(true);
    void load();
  };

  const face = (
    <Button
      data-testid={ADD_BUTTON_ID}
      id={ADD_BUTTON_ID}
      onClick={loaded ? undefined : press}
      size="sm"
      type="button"
      variant="outline"
    >
      <Icon icon={Plus} size="sm" />
      <span className={addLabel()}>Add</span>
    </Button>
  );
  return (
    <div className={addSpot()}>
      {loaded ? (
        <loaded.Menu initiallyFocused={loaded.focused} initiallyOpen={pressed} trigger={face} />
      ) : (
        face
      )}
    </div>
  );
};
