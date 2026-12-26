import type { BusinessInvitationWrites } from "../../data/businessInvitations";
import type { BusinessJoinProps } from "./BusinessJoin";

const idle: BusinessInvitationWrites = {
  send: () => {},
  running: null,
  made: null,
  ready: null,
  problem: null,
};
const base = { writes: idle, onCancel: () => undefined } satisfies BusinessJoinProps;

export const businessJoinStates = {
  paste: base,
  notALink: {
    ...base,
    writes: {
      ...idle,
      problem: {
        kind: "check",
        message: "That is not a link to a business. Copy the whole link and try again.",
        signInAgain: false,
      },
    },
  },
  ready: {
    ...base,
    writes: {
      ...idle,
      ready: {
        kind: "ready",
        token: "p".repeat(43),
        invitation: { business: "Acme Ltd", ownerName: "Alex", name: "Priya", role: "director" },
      },
    },
  },
} satisfies Record<string, BusinessJoinProps>;
