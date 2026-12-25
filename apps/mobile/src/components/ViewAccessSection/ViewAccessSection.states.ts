import type { ViewAccessDto } from "@flump/api-contract";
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
  endsOn: "2026-12-10",
  endedOn: "2026-11-30",
};

const base: ViewAccessSectionProps = {
  access: { items: [], taxYears: [] },
  failed: false,
  retrying: false,
  onRetry: () => {},
  on: true,
  // Sends nothing: the gallery only draws each state.
  stop: { send: () => {}, running: null, stopped: null, failed: null },
  website: { url: "https://app.example/app/settings", exact: true },
};
const holding = (...items: Array<ViewAccessDto>) => ({ items, taxYears: [] });

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const viewAccessSectionStates = {
  nobody: base,
  open: { ...base, access: holding(OPEN) },
  waiting: { ...base, access: holding(WAITING) },
  stopping: { ...base, access: holding(OPEN, WAITING), stop: { ...base.stop, running: OPEN.id } },
  stopped: { ...base, access: holding(WAITING), stop: { ...base.stop, stopped: OPEN } },
  notStopped: { ...base, access: holding(OPEN), stop: { ...base.stop, failed: OPEN.id } },
  ended: { ...base, access: holding(ENDED) },
  areaOff: { ...base, on: false, access: holding(OPEN) },
  notLoaded: { ...base, access: undefined, failed: true },
} satisfies Record<string, ViewAccessSectionProps>;
