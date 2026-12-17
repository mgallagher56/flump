/**
 * Saved profiles the setup screen opens with, for its tests and the 200% text checks: a first visit
 * before the tour, a first visit once the tour is seen (skipped or finished), and a return after
 * "Save and exit" with take-home pay and housing saved.
 */
export const onboardingProfileStates = {
  beforeTour: {
    onboardingCompleted: false,
    updatedAt: "2026-12-01T10:00:00.000Z",
    introsSeen: [],
  },
  /** A backend from before the intro, which sends no `introsSeen` and could not save it. */
  noIntrosField: { onboardingCompleted: false, updatedAt: "2026-12-01T10:00:00.000Z" },
  fresh: {
    onboardingCompleted: false,
    updatedAt: "2026-12-01T10:00:00.000Z",
    introsSeen: ["tour"],
  },
  resumed: {
    onboardingCompleted: false,
    updatedAt: "2026-12-01T10:00:00.000Z",
    introsSeen: ["tour"],
    monthlyTakeHome: 2900,
    taxRegion: "SCOTLAND",
    housingStatus: "renting",
    monthlyHousingCost: 950,
    monthlyOtherOutgoings: 600,
  },
} as const;
