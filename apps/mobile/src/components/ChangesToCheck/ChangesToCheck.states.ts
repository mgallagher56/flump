import { OFFLINE_EDITS } from "../../copy/offline";
import type { ChangesToCheckProps } from "./ChangesToCheck";

const noop = () => {};

/**
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories). The sets that
 * name the device are getters, read when used: the words name the device, which the app sets as it
 * starts, not when this module loads.
 */
export const changesToCheckStates = {
  none: { items: [] },
  get clash(): ChangesToCheckProps {
    return {
      items: [
        {
          id: "e1",
          message: OFFLINE_EDITS.clash("Gym"),
          fields: [{ label: "Amount", mine: "£40", theirs: "£38" }],
          actions: [
            { label: OFFLINE_EDITS.keepMine, onPress: noop },
            { label: OFFLINE_EDITS.keepTheirs, onPress: noop },
          ],
        },
      ],
    };
  },
  several: {
    items: [
      {
        id: "e2",
        message: OFFLINE_EDITS.gone("Car loan"),
        actions: [{ label: OFFLINE_EDITS.discard, onPress: noop }],
      },
      {
        id: "e3",
        message: OFFLINE_EDITS.maybeSaved("Swimming"),
        actions: [
          { label: OFFLINE_EDITS.addAgain, onPress: noop },
          { label: OFFLINE_EDITS.alreadyThere, onPress: noop },
        ],
      },
    ],
  },
} satisfies Record<string, ChangesToCheckProps>;
