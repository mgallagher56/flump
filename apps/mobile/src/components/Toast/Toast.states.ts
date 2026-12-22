import { OFFLINE_EDITS } from "../../copy/offline";
import type { ToastProps } from "./Toast";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const toastStates = {
  saved: { message: "Saved your October balances." },
  overlay: { message: "Saved", placement: "overlay" },
  /** An edit kept on this phone until it is back online: a notice, not a success. */
  waiting: { message: OFFLINE_EDITS.kept },
  hidden: { message: null },
} satisfies Record<string, ToastProps>;
