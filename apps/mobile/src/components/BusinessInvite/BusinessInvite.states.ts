import type { BusinessInvitationWrites } from "../../data/businessInvitations";
import { JOINING } from "../../data/businessTestData";
import type { BusinessInviteProps } from "./BusinessInvite";

const idle: BusinessInvitationWrites = {
  send: () => {},
  running: null,
  made: null,
  ready: null,
  problem: null,
};
const EXPIRES = "2026-12-29T09:00:00.000Z";
const TOKEN = "p".repeat(43);
const base = {
  person: JOINING,
  writes: idle,
  webAppOrigin: "https://app.example",
  onClose: () => undefined,
} satisfies BusinessInviteProps;
const open = { ...base, person: { ...JOINING, invitedUntil: EXPIRES } };

export const businessInviteStates = {
  start: base,
  linkMade: {
    ...open,
    writes: { ...idle, made: { kind: "made", token: TOKEN, expiresAt: EXPIRES } },
  },
  linkOpen: open,
  signInAgain: {
    ...base,
    writes: { ...idle, problem: { kind: "make", message: "", signInAgain: true } },
  },
} satisfies Record<string, BusinessInviteProps>;
