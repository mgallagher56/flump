import { act } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { PageActionsContext } from "../navigation/pageActions";
import type { PageAction, PageActionsOwner, PageActionsRegistry } from "../navigation/pageActions";

/**
 * A stand-in for the quick actions plus's host in a screen test: wraps the screen so it reports its
 * own main actions ("On this page"), and reads or presses them as the plus menu would.
 */
export function pageActionsProbe() {
  let held: { owner: PageActionsOwner; actions: ReadonlyArray<PageAction> } | null = null;
  const holders = new Set<PageActionsOwner>();
  const registry: PageActionsRegistry = {
    set: (owner, actions) => {
      held = { owner, actions };
    },
    clear: (owner) => {
      if (held?.owner === owner) {
        held = null;
      }
    },
    hold: (owner) => {
      holders.add(owner);
      return () => holders.delete(owner);
    },
  };
  const actions = (): ReadonlyArray<PageAction> => held?.actions ?? [];
  return {
    wrap: (ui: ReactElement) => (
      <PageActionsContext.Provider value={registry}>{ui}</PageActionsContext.Provider>
    ),
    /** The labels "On this page" would show, in order. */
    labels: () => actions().map((action) => action.label),
    actions,
    /** Whether the page takes the plus away (`usePlusHeld`). */
    plusHeld: () => holders.size > 0,
    /** Presses the page action with this label, as the menu item would. */
    press: async (label: string) => {
      const action = actions().find((a) => a.label === label);
      if (!action) {
        throw new Error(`No page action "${label}"; there are: ${actions().map((a) => a.label)}`);
      }
      await act(async () => action.onPress());
    },
  };
}
