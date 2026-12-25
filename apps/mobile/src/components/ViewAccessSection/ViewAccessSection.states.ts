import type { ViewAccessDto } from "@flump/api-contract";
import type { ViewAccessRead } from "../../data/viewAccess";
import type { ViewAccessSectionProps } from "./ViewAccessSection";

export const OPEN: ViewAccessDto = {
  id: "a5a4bb1e-52e8-4c0e-9f6e-0d3c1d3a7a01",
  email: "sam@example.com",
  kind: "accountant",
  parts: ["pay", "budget"],
  taxYears: ["2026/27"],
  status: "open",
  givenAt: "2026-12-25T10:00:00.000Z",
  endsOn: "2027-03-25",
  linkExpiresAt: null,
  firstLookedOn: "2026-12-27",
  lastLookedOn: "2027-01-04",
  endedOn: null,
};
export const WAITING: ViewAccessDto = {
  ...OPEN,
  id: "a5a4bb1e-52e8-4c0e-9f6e-0d3c1d3a7a02",
  email: "jo@example.org",
  kind: "adviser",
  parts: ["accounts"],
  taxYears: [],
  status: "waiting",
  givenAt: "2026-12-24T10:00:00.000Z",
  linkExpiresAt: "2027-01-01T10:00:00.000Z",
  firstLookedOn: null,
  lastLookedOn: null,
};
export const ENDED: ViewAccessDto = {
  ...OPEN,
  id: "a5a4bb1e-52e8-4c0e-9f6e-0d3c1d3a7a03",
  email: null,
  kind: "other",
  status: "ended",
  givenAt: "2026-11-10T10:00:00.000Z",
  endsOn: "2026-12-10",
  endedOn: "2026-11-30",
};

const holding = (...items: Array<ViewAccessDto>): ViewAccessRead => ({
  access: { items, taxYears: [] },
  failed: false,
  failures: 0,
  reading: false,
  readAgain: () => {},
});
const NOT_READ: ViewAccessRead = { ...holding(), access: undefined, failed: true };
const base: ViewAccessSectionProps = {
  read: holding(),
  on: true,
  // Sends nothing: the gallery only draws each state.
  stop: { send: () => {}, running: null, stopped: null, failed: null },
  website: { url: "https://app.example/app/settings", exact: true },
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const viewAccessSectionStates = {
  nobody: base,
  open: { ...base, read: holding(OPEN) },
  waiting: { ...base, read: holding(WAITING) },
  stopping: { ...base, read: holding(OPEN, WAITING), stop: { ...base.stop, running: OPEN.id } },
  stopped: { ...base, read: holding(WAITING), stop: { ...base.stop, stopped: OPEN } },
  notStopped: { ...base, read: holding(OPEN), stop: { ...base.stop, failed: OPEN.id } },
  ended: { ...base, read: holding(ENDED) },
  areaOff: { ...base, on: false, read: holding(OPEN) },
  mayBeOld: { ...base, read: { ...holding(OPEN), failed: true } },
  notLoaded: { ...base, read: NOT_READ },
} satisfies Record<string, ViewAccessSectionProps>;
