import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { HideAmounts } from "../../auth/hideAmounts";
import { useSession } from "../../auth/SessionProvider";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import type { HideAmountsChoice } from "../../theme/hideAmounts";
import { Loading } from "../Loading/Loading";

/**
 * Hide amounts' choice for the signed-in shell (E12 S18 rulings 2 and 3), inside `app/(app)` and
 * never at the root, so the signed-out calculators reach no store through it. The flag is read
 * before the first signed-in frame: until it is, the loading screen shows and no figure is drawn,
 * so none flashes. It only provides the choice; Home and the Accounts list turn it into hiding
 * (`useHideAmountsHere`), so every other page stays readable. Absent where the session has none.
 */
export function HideAmountsProvider({ children }: { children: ReactNode }) {
  const hideAmounts = useSession()?.hideAmounts;
  return hideAmounts ? <WithStore hideAmounts={hideAmounts}>{children}</WithStore> : children;
}

function WithStore({ hideAmounts, children }: { hideAmounts: HideAmounts; children: ReactNode }) {
  const phase = useSyncExternalStore(hideAmounts.subscribe, hideAmounts.getPhase);
  useEffect(() => {
    void hideAmounts.start();
  }, [hideAmounts]);
  const choice = useMemo<HideAmountsChoice>(
    () => ({
      on: phase === "on",
      setOn: (next) => void (next ? hideAmounts.turnOn() : hideAmounts.turnOff()),
    }),
    [phase, hideAmounts],
  );
  if (phase === "checking") {
    return <Loading />;
  }
  return (
    <HideAmountsChoiceContext.Provider value={choice}>{children}</HideAmountsChoiceContext.Provider>
  );
}
