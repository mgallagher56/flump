import type { PlanSectionProps } from "./PlanSection";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const planSectionStates = {
  free: { state: { kind: "ready", entitlements: { plus: false, until: null, source: null } } },
  monthly: {
    state: {
      kind: "ready",
      entitlements: { plus: true, until: "2027-01-16T10:00:00.000Z", source: "stripe" },
    },
  },
  noEndDate: {
    state: { kind: "ready", entitlements: { plus: true, until: null, source: "manual" } },
  },
  grant: {
    state: {
      kind: "ready",
      entitlements: { plus: true, until: "2027-03-31T23:30:00.000Z", source: "manual" },
    },
  },
  loading: { state: { kind: "loading" } },
  offline: { state: { kind: "offline" } },
  unavailable: { state: { kind: "unavailable" } },
} satisfies Record<string, PlanSectionProps>;
