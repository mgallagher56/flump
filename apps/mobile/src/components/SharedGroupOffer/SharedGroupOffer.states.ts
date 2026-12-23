import { SPLIT_JOIN } from "@flump/copy/splitCosts";
import type { SharedGroupOfferProps } from "./SharedGroupOffer";

const noop = () => undefined;
const guest = {
  pending: false,
  error: null,
  onCreateAccount: noop,
  onSignIn: noop,
  onOpenCalculators: noop,
};
const join = { kind: "join", name: "Sam", pending: false, error: null, onJoin: noop } as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sharedGroupOfferStates = {
  account: { ...guest, kind: "account", groups: true },
  groupsClosed: { ...guest, kind: "account", groups: false },
  join,
  joinRefused: { ...join, error: SPLIT_JOIN.taken },
} satisfies Record<string, SharedGroupOfferProps>;
