import type { PlusSharingResponse } from "@flump/api-contract";
import type { PlusSharingWrites } from "../../data/plusSharing";
import type { PlusForTwoSectionProps } from "./PlusForTwoSection";

const NOTHING: PlusSharingResponse = {
  paysForTwo: false,
  canMoveTo: [],
  secondPerson: null,
  invitation: null,
  paidForByOther: null,
};
/** Writes that send nothing: the gallery only draws each state. */
const idle: PlusSharingWrites = {
  send: () => {},
  running: null,
  made: null,
  ready: null,
  problem: null,
};
const base = { onSale: true, writes: idle, webAppOrigin: "https://app.example" };
const EXPIRES = "2027-01-16T10:00:00.000Z";
const JOINED = "2027-01-03T10:00:00.000Z";
const TOKEN = "p".repeat(43);

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const plusForTwoSectionStates = {
  nobodyYet: { ...base, sharing: { ...NOTHING, paysForTwo: true } },
  linkMade: {
    ...base,
    sharing: { ...NOTHING, paysForTwo: true, invitation: { expiresAt: EXPIRES } },
    writes: { ...idle, made: { kind: "made", token: TOKEN, expiresAt: EXPIRES } },
  },
  linkOpen: {
    ...base,
    sharing: { ...NOTHING, paysForTwo: true, invitation: { expiresAt: EXPIRES } },
  },
  placeTaken: {
    ...base,
    sharing: { ...NOTHING, paysForTwo: true, secondPerson: { joinedAt: JOINED, endsAt: null } },
  },
  placeEnding: {
    ...base,
    sharing: { ...NOTHING, paysForTwo: true, secondPerson: { joinedAt: JOINED, endsAt: EXPIRES } },
  },
  planEnded: {
    ...base,
    sharing: { ...NOTHING, secondPerson: { joinedAt: JOINED, endsAt: null } },
  },
  paidForByOther: { ...base, sharing: { ...NOTHING, paidForByOther: { endsAt: null } } },
  pasteALink: { ...base, sharing: NOTHING },
  linkChecked: {
    ...base,
    sharing: NOTHING,
    writes: { ...idle, ready: { kind: "ready", token: TOKEN, hasOwnPlus: true } },
  },
} satisfies Record<string, PlusForTwoSectionProps>;
