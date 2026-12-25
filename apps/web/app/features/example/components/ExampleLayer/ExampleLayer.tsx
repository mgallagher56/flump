import { useEffect, useState } from "react";
import type { FC } from "react";
import { useFetchers, useLocation, useNavigation, useSubmit } from "react-router";
import type { ExampleShown } from "~/hooks/useExample";
import { onExampleRefusal } from "~/services/exampleRefusal";
import { EXAMPLE_PATH } from "../../examplePaths";
import { ExampleNotice } from "../ExampleNotice/ExampleNotice";
import { ExampleSwitch } from "../ExampleSwitch/ExampleSwitch";

/** Whether a form on the page is being sent, other than the example's own. */
function useIsSaving(): boolean {
  const sent = [useNavigation(), ...useFetchers()];
  return sent.some(
    ({ state, formMethod, formAction }) =>
      state === "submitting" &&
      formMethod !== undefined &&
      formMethod !== "GET" &&
      formAction?.split("?")[0] !== EXAMPLE_PATH,
  );
}

/**
 * What floats over the pages of an example: the switch, and "This is an example" after anything on
 * a page that saves as it is pressed. Forms in a dialog never open (`DialogStandInContext`), and the
 * server refuses every save, so this only says why nothing changed.
 */
export const ExampleLayer: FC<{ example: ExampleShown }> = ({ example }) => {
  const [noticeOpen, setNoticeOpen] = useState(false);
  const { pathname, search } = useLocation();
  const submit = useSubmit();
  useEffect(() => {
    onExampleRefusal(() => setNoticeOpen(true));
    return () => onExampleRefusal(null);
  }, []);
  const saving = useIsSaving();
  const [wasSaving, setWasSaving] = useState(saving);
  if (saving !== wasSaving) {
    setWasSaving(saving);
    if (saving) {
      setNoticeOpen(true);
    }
  }
  return (
    <>
      <ExampleSwitch
        chosen={example.id}
        details={example.details}
        offered={example.offered}
        onPick={(id) =>
          void submit(
            { example: id, back: `${pathname}${search}` },
            { method: "post", action: `${EXAMPLE_PATH}?index`, preventScrollReset: true },
          )
        }
      />
      <ExampleNotice open={noticeOpen} onOpenChange={setNoticeOpen} />
    </>
  );
};
